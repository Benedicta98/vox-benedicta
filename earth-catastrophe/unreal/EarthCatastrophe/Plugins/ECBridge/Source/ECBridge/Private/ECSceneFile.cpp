#include "ECSceneFile.h"
#include "ECJson.h"
#include "Misc/DateTime.h"
#include "Misc/FileHelper.h"

using namespace ECJson;

FECSceneFile::FTracks FECSceneFile::ReadTracks(const FObj& O)
{
	FTracks Out;
	if (O.IsValid())
	{
		for (const auto& Pair : O->Values)
		{
			if (!Pair.Value.IsValid() || Pair.Value->Type != EJson::Array) { continue; }
			FTrack& Track = Out.Add(FName(*Pair.Key));
			for (const TSharedPtr<FJsonValue>& V : Pair.Value->AsArray())
			{
				double Number = 0.0;
				V->TryGetNumber(Number); // text tracks (phase) are read separately
				Track.Add(Number);
			}
		}
	}
	return Out;
}

static TArray<FName> ReadNames(const FObj& O, const TCHAR* Key)
{
	TArray<FName> Out;
	const TArray<TSharedPtr<FJsonValue>>* List = nullptr;
	if (O.IsValid() && O->TryGetArrayField(FString(Key), List))
	{
		for (const TSharedPtr<FJsonValue>& V : *List) { Out.Add(FName(*V->AsString())); }
	}
	return Out;
}

bool FECSceneFile::Load(const FString& Path, FString& Error)
{
	*this = FECSceneFile();
	FString Text;
	if (!FFileHelper::LoadFileToString(Text, *Path)) { Error = TEXT("cannot read ") + Path; return false; }
	const FObj Root = Parse(Text);
	FString Format;
	double Version = 0.0;
	Get(Root, TEXT("format"), Format);
	Get(Root, TEXT("version"), Version);
	if (Format != TEXT("earth-catastrophe-scene") || Version > 1.0) { Error = TEXT("not a scene file this plugin can read: ") + Path; return false; }

	ReadSource(Root, Base.Source);
	Base.Disclaimer = ReadDisclaimer(Root);
	const FObj Origin = Child(Root, TEXT("origin"));
	Get(Origin, TEXT("lat"), Base.OriginLat);
	Get(Origin, TEXT("lon"), Base.OriginLon);
	Get(Origin, TEXT("radiusKm"), Base.RadiusKm);
	Get(Child(Origin, TEXT("nearestCity")), TEXT("nameHu"), Base.PlaceName);
	Get(Root, TEXT("seaLevelM"), Base.SeaLevelM);
	Base.TerrainRef = Path;
	ReadTerrain(Child(Root, TEXT("terrain")), Patch);

	const FObj Track = Child(Root, TEXT("track"));
	FTrack TickList;
	Get(Track, TEXT("ticks"), TickList);
	if (TickList.Num() < 2 || Patch.N == 0) { Error = TEXT("the scene file has no frames or no terrain: ") + Path; return false; }

	FString Start;
	Get(Child(Root, TEXT("time")), TEXT("startDate"), Start);
	FDateTime Date;
	if (FDateTime::ParseIso8601(*Start, Date)) { StartEpochSeconds = static_cast<double>(Date.ToUnixTimestamp()); }

	Sun = ReadTracks(Child(Track, TEXT("sun")));
	const FObj EventTrack = Child(Track, TEXT("event"));
	Event = ReadTracks(EventTrack);
	EventParams = ReadTracks(Child(EventTrack, TEXT("params")));
	Impact = ReadTracks(Child(EventTrack, TEXT("impact")));
	Phases = ReadNames(EventTrack, TEXT("phase"));
	const FObj EffectTrack = Child(Track, TEXT("effects"));
	Get(EffectTrack, TEXT("kind"), EffectKind);
	Get(EffectTrack, TEXT("intensity"), EffectIntensity);
	Effects = ReadTracks(Child(EffectTrack, TEXT("values")));
	Wind = ReadTracks(Child(Track, TEXT("wind")));
	Globals = ReadTracks(Child(Track, TEXT("globals")));
	const FObj FieldTracks = Child(Track, TEXT("fields"));
	if (FieldTracks.IsValid())
	{
		for (const auto& Pair : FieldTracks->Values)
		{
			const FObj* Field = nullptr;
			if (Pair.Value.IsValid() && Pair.Value->TryGetObject(Field)) { Get(*Field, TEXT("centre"), Fields.Add(FName(*Pair.Key))); }
		}
	}

	const FObj Focus = Child(Root, TEXT("event"));
	if (Focus.IsValid())
	{
		FECSceneEvent& Lead = Base.Events.AddDefaulted_GetRef();
		ReadEvent(Focus, Lead.Event);
		Base.FocusEventId = Lead.Event.Id;
	}
	const FObj CityTrack = Child(Track, TEXT("cities"));
	for (const FObj& C : Children(Root, TEXT("cities")))
	{
		FECSceneCity& City = Base.Cities.AddDefaulted_GetRef();
		ReadCityInfo(C, City.Info);
		City.State.Id = City.Info.Id;
		Get(C, TEXT("eastKm"), City.EastKm);
		Get(C, TEXT("northKm"), City.NorthKm);
		CityTracks.Add(ReadTracks(Child(CityTrack, *FString::FromInt(City.Info.Id))));
	}
	for (const FObj& R : Children(Root, TEXT("related")))
	{
		FRelated& Rel = Related.AddDefaulted_GetRef();
		// The per-frame arrays share names with event fields; only the scalars are read here.
		Get(R, TEXT("id"), Rel.Event.Id);
		Get(R, TEXT("type"), Rel.Event.Type);
		Get(R, TEXT("category"), Rel.Event.Category);
		Get(R, TEXT("name"), Rel.Event.Name);
		Get(R, TEXT("startTick"), Rel.Event.StartTick);
		Get(R, TEXT("endTick"), Rel.Event.EndTick);
		Get(R, TEXT("frames"), Rel.Frames);
		Get(R, TEXT("eastKm"), Rel.East);
		Get(R, TEXT("northKm"), Rel.North);
		Get(R, TEXT("radiusKm"), Rel.Radius);
		Get(R, TEXT("severity"), Rel.Severity);
		Rel.Phases = ReadNames(R, TEXT("phase"));
	}
	Ticks = MoveTemp(TickList);
	return true;
}

void FECSceneFile::Locate(double Tick, int32& Frame, double& Alpha) const
{
	Frame = 0;
	Alpha = 0.0;
	while (Frame + 1 < Ticks.Num() && Ticks[Frame + 1] <= Tick) { ++Frame; }
	if (Frame + 1 < Ticks.Num() && Tick > Ticks[Frame]) { Alpha = (Tick - Ticks[Frame]) / (Ticks[Frame + 1] - Ticks[Frame]); }
}

double FECSceneFile::Value(const FTrack* Track, int32 Frame, double Alpha, double Default)
{
	if (!Track || !Track->IsValidIndex(Frame)) { return Default; }
	const double A = (*Track)[Frame];
	return Alpha > 0.0 && Track->IsValidIndex(Frame + 1) ? FMath::Lerp(A, (*Track)[Frame + 1], Alpha) : A;
}

/** Interpolates compass angles the short way round. */
static double AngleAt(const TArray<double>* Track, int32 Frame, double Alpha, double Default)
{
	if (!Track || !Track->IsValidIndex(Frame)) { return Default; }
	const double A = (*Track)[Frame];
	if (!Track->IsValidIndex(Frame + 1)) { return A; }
	return A + FMath::FindDeltaAngleDegrees(A, (*Track)[Frame + 1]) * Alpha;
}

void FECSceneFile::Sample(double Tick, FECSceneState& Out) const
{
	Out = Base;
	int32 F = 0;
	double A = 0.0;
	Tick = FMath::Clamp(Tick, FromTick(), ToTick());
	Locate(Tick, F, A);
	Out.Tick = Tick;
	Out.DateIso = FDateTime::FromUnixTimestamp(static_cast<int64>(StartEpochSeconds + (Tick - FromTick()) * 3600.0)).ToIso8601();

	Out.SunElevationDeg = Value(Sun.Find(TEXT("elevationDeg")), F, A, 45.0);
	Out.SunAzimuthDeg = AngleAt(Sun.Find(TEXT("azimuthDeg")), F, A, 180.0);
	Out.TempC = static_cast<float>(Value(Fields.Find(TEXT("temp")), F, A, 15.0));
	Out.PrecipMmDay = static_cast<float>(Value(Fields.Find(TEXT("precip")), F, A, 0.0));
	Out.SnowCm = static_cast<float>(Value(Fields.Find(TEXT("snow")), F, A, 0.0));
	Out.Smoke = static_cast<float>(Value(Fields.Find(TEXT("smoke")), F, A, 0.0));
	Out.AshAir = static_cast<float>(Value(Fields.Find(TEXT("ashAir")), F, A, 0.0));
	Out.AshMm = static_cast<float>(Value(Fields.Find(TEXT("ash")), F, A, 0.0));
	Out.WindMs = static_cast<float>(Value(Wind.Find(TEXT("speedMs")), F, A, 0.0));
	Out.WindFromDeg = static_cast<float>(AngleAt(Wind.Find(TEXT("fromDeg")), F, A, 0.0));
	Out.Sunlight = static_cast<float>(Value(Globals.Find(TEXT("sunlight")), F, A, 1.0));
	Out.SeaLevelM = Value(Globals.Find(TEXT("seaLevelM")), F, A, Base.SeaLevelM);
	Out.CloudCover = FMath::Clamp(0.15f + Out.PrecipMmDay / 15.f, 0.f, 1.f); // same rule as sim/bridge/local.js

	// What an earthquake or an impact breaks, it breaks within its first minutes: the damage booked
	// for that hour grows while the ground shakes instead of creeping in before the event starts.
	double DamageFrame = F, DamageAlpha = A;
	if (FECSceneEvent* Lead = Out.Events.Num() ? &Out.Events[0] : nullptr)
	{
		const bool bSudden = EffectKind == TEXT("earthquake") || EffectKind == TEXT("impact");
		const double Alpha = bSudden ? 0.0 : A;
		FECEvent& E = Lead->Event;
		E.Phase = Phases.IsValidIndex(F) ? Phases[F] : NAME_None;
		E.EndTick = Value(Event.Find(TEXT("active")), F, 0.0, 0.0) > 0.5 ? -1 : FMath::Max(E.EndTick, 0);
		E.Latitude = Value(Event.Find(TEXT("lat")), F, Alpha, E.Latitude);
		E.Longitude = AngleAt(Event.Find(TEXT("lon")), F, Alpha, E.Longitude);
		E.Severity = static_cast<float>(Value(Event.Find(TEXT("severity")), F, Alpha, 0.0));
		E.RadiusKm = static_cast<float>(Value(Event.Find(TEXT("radiusKm")), F, Alpha, 0.0));
		Lead->EastKm = Value(Event.Find(TEXT("eastKm")), F, Alpha, 0.0);
		Lead->NorthKm = Value(Event.Find(TEXT("northKm")), F, Alpha, 0.0);
		for (const TPair<FName, FTrack>& P : EventParams) { E.NumberParams.Add(P.Key, Value(&P.Value, F, Alpha, 0.0)); }
		E.Impact.Deaths = Value(Impact.Find(TEXT("deaths")), F, Alpha, 0.0);
		E.Impact.Injured = Value(Impact.Find(TEXT("injured")), F, Alpha, 0.0);
		E.Impact.Displaced = Value(Impact.Find(TEXT("displaced")), F, Alpha, 0.0);
		E.Impact.LossUsd = Value(Impact.Find(TEXT("lossUsd")), F, Alpha, 0.0);
		FECEffects& X = Lead->Effects;
		X.Kind = EffectKind;
		X.Intensity = static_cast<float>(Value(&EffectIntensity, F, Alpha, 0.0));
		X.AgeTicks = Tick - E.StartTick;
		for (const TPair<FName, FTrack>& P : Effects)
		{
			const bool bAngle = P.Key.ToString().EndsWith(TEXT("Deg")); // compass directions wrap at 360
			X.Values.Add(P.Key, bAngle ? AngleAt(&P.Value, F, Alpha, 0.0) : Value(&P.Value, F, Alpha, 0.0));
		}
		X.DistKm = FMath::Sqrt(Lead->EastKm * Lead->EastKm + Lead->NorthKm * Lead->NorthKm);
		X.BearingDeg = FMath::RadiansToDegrees(FMath::Atan2(Lead->EastKm, Lead->NorthKm));
		if (bSudden)
		{
			DamageAlpha = 0.0;
			const double Seconds = X.AgeTicks * 3600.0 - X.Get(TEXT("sWaveDelayS"));
			const double Duration = FMath::Max(2.0, X.Get(TEXT("strongMotionS"), 20.0));
			if (Tick >= E.StartTick && Seconds < Duration && F > 0)
			{
				DamageFrame = F - 1;
				DamageAlpha = FMath::Clamp(Seconds / Duration, 0.0, 1.0);
			}
		}
	}

	const int32 DF = static_cast<int32>(DamageFrame);
	for (int32 i = 0; i < Out.Cities.Num(); ++i)
	{
		const FTracks& T = CityTracks[i];
		FECSceneCity& C = Out.Cities[i];
		const auto At = [&T, DF, DamageAlpha](const TCHAR* Key, double Default) { return Value(T.Find(FName(Key)), DF, DamageAlpha, Default); };
		C.State.Population = At(TEXT("pop"), C.Info.Population);
		C.State.Deaths = At(TEXT("deaths"), 0.0);
		C.State.Injured = At(TEXT("injured"), 0.0);
		C.State.Displaced = At(TEXT("displaced"), 0.0);
		C.State.Evacuated = At(TEXT("evacuated"), 0.0);
		C.State.Alert = static_cast<int32>(Value(T.Find(TEXT("alert")), F, 0.0, 0.0));
		C.State.Damage = static_cast<float>(At(TEXT("damage"), 0.0));
		C.State.Power = static_cast<float>(At(TEXT("power"), 1.0));
		C.State.Comms = static_cast<float>(At(TEXT("comms"), 1.0));
		C.State.Water = static_cast<float>(At(TEXT("water"), 1.0));
		C.State.Transport = static_cast<float>(At(TEXT("transport"), 1.0));
		C.State.Health = static_cast<float>(At(TEXT("health"), 1.0));
		C.FloodM = static_cast<float>(Value(T.Find(TEXT("floodM")), F, A, 0.0));
		C.Fire = static_cast<float>(Value(T.Find(TEXT("fire")), F, A, 0.0));
		C.Smoke = static_cast<float>(Value(T.Find(TEXT("smoke")), F, A, 0.0));
		C.AshMm = static_cast<float>(Value(T.Find(TEXT("ashMm")), F, A, 0.0));
	}

	for (const FRelated& R : Related)
	{
		const int32 I = R.Frames.IndexOfByPredicate([F](double Frame) { return static_cast<int32>(Frame) == F; });
		if (I == INDEX_NONE) { continue; } // not active at this frame
		FECSceneEvent& E = Out.Events.AddDefaulted_GetRef();
		E.Event = R.Event;
		E.Event.EndTick = -1;
		E.Effects.AgeTicks = Tick - E.Event.StartTick;
		// Water that comes with the main event; its depth is in the city tracks.
		if (E.Event.Type == TEXT("tsunami") || E.Event.Type.ToString().Contains(TEXT("flood"))) { E.Effects.Kind = TEXT("flood"); }
		E.Event.Phase = R.Phases.IsValidIndex(I) ? R.Phases[I] : NAME_None;
		E.EastKm = Value(&R.East, I, 0.0, 0.0);
		E.NorthKm = Value(&R.North, I, 0.0, 0.0);
		E.Event.RadiusKm = static_cast<float>(Value(&R.Radius, I, 0.0, 0.0));
		E.Event.Severity = static_cast<float>(Value(&R.Severity, I, 0.0, 0.0));
	}
}
