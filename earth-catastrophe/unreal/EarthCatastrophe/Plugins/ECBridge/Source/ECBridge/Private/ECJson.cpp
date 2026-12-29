#include "ECJson.h"
#include "Misc/Base64.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"

namespace ECJson
{
	FObj Parse(const FString& Text)
	{
		FObj Object;
		const TSharedRef<TJsonReader<>> Reader = TJsonReaderFactory<>::Create(Text);
		return FJsonSerializer::Deserialize(Reader, Object) ? Object : nullptr;
	}

	FString ToText(const FObj& Object)
	{
		FString Text;
		if (Object.IsValid())
		{
			const TSharedRef<TJsonWriter<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>> Writer = TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Text);
			FJsonSerializer::Serialize(Object.ToSharedRef(), Writer);
		}
		return Text;
	}

	void Get(const FObj& O, const TCHAR* Key, double& Out)
	{
		double V = 0.0;
		if (O.IsValid() && O->TryGetNumberField(FString(Key), V)) { Out = V; }
	}

	void Get(const FObj& O, const TCHAR* Key, float& Out)
	{
		double V = Out;
		Get(O, Key, V);
		Out = static_cast<float>(V);
	}

	void Get(const FObj& O, const TCHAR* Key, int32& Out)
	{
		double V = Out;
		Get(O, Key, V);
		Out = static_cast<int32>(FMath::RoundToDouble(V));
	}

	void Get(const FObj& O, const TCHAR* Key, bool& Out)
	{
		bool V = false;
		if (O.IsValid() && O->TryGetBoolField(FString(Key), V)) { Out = V; }
	}

	void Get(const FObj& O, const TCHAR* Key, FString& Out)
	{
		FString V;
		if (O.IsValid() && O->TryGetStringField(FString(Key), V)) { Out = V; }
	}

	void Get(const FObj& O, const TCHAR* Key, FName& Out)
	{
		FString V;
		if (O.IsValid() && O->TryGetStringField(FString(Key), V)) { Out = FName(*V); }
	}

	void Get(const FObj& O, const TCHAR* Key, TArray<double>& Out)
	{
		const TArray<TSharedPtr<FJsonValue>>* List = nullptr;
		if (!O.IsValid() || !O->TryGetArrayField(FString(Key), List)) { return; }
		Out.Reset(List->Num());
		for (const TSharedPtr<FJsonValue>& V : *List) { Out.Add(V->AsNumber()); }
	}

	void Get(const FObj& O, const TCHAR* Key, TArray<float>& Out)
	{
		TArray<double> Wide;
		Get(O, Key, Wide);
		Out.Reset(Wide.Num());
		for (const double V : Wide) { Out.Add(static_cast<float>(V)); }
	}

	FObj Child(const FObj& O, const TCHAR* Key)
	{
		const FObj* Found = nullptr;
		return O.IsValid() && O->TryGetObjectField(FString(Key), Found) ? *Found : nullptr;
	}

	TArray<FObj> Children(const FObj& O, const TCHAR* Key)
	{
		TArray<FObj> Out;
		const TArray<TSharedPtr<FJsonValue>>* List = nullptr;
		if (O.IsValid() && O->TryGetArrayField(FString(Key), List))
		{
			for (const TSharedPtr<FJsonValue>& V : *List)
			{
				const FObj* Found = nullptr;
				if (V.IsValid() && V->TryGetObject(Found)) { Out.Add(*Found); }
			}
		}
		return Out;
	}

	/** Numbers and booleans (0 / 1) of an object. */
	static void ReadNumbers(const FObj& O, TMap<FName, double>& Out)
	{
		if (!O.IsValid()) { return; }
		for (const auto& Pair : O->Values)
		{
			if (!Pair.Value.IsValid()) { continue; }
			const FName Key(*Pair.Key);
			if (Pair.Value->Type == EJson::Number) { Out.Add(Key, Pair.Value->AsNumber()); }
			else if (Pair.Value->Type == EJson::Boolean) { Out.Add(Key, Pair.Value->AsBool() ? 1.0 : 0.0); }
		}
	}

	void ReadSource(const FObj& Message, FECSource& Out)
	{
		const FObj S = Child(Message, TEXT("source"));
		Get(S, TEXT("status"), Out.Status);
		Get(S, TEXT("label"), Out.Label);
		Get(S, TEXT("note"), Out.Note);
		Get(S, TEXT("scenario"), Out.Scenario);
		Get(S, TEXT("seed"), Out.Seed);
	}

	FString ReadDisclaimer(const FObj& Message)
	{
		FString Hu = TEXT("Fikt\u00EDv szimul\u00E1ci\u00F3"), En = TEXT("Fictional simulation");
		const FObj D = Child(Message, TEXT("disclaimer"));
		Get(D, TEXT("hu"), Hu);
		Get(D, TEXT("en"), En);
		return Hu + TEXT(" / ") + En;
	}

	void ReadTime(const FObj& O, FECTime& Out)
	{
		Get(O, TEXT("tick"), Out.Tick);
		Get(O, TEXT("day"), Out.Day);
		Get(O, TEXT("elapsedDays"), Out.ElapsedDays);
		Get(O, TEXT("date"), Out.DateIso);
		Get(O, TEXT("year"), Out.Year);
		Get(O, TEXT("hour"), Out.Hour);
		Get(O, TEXT("dayOfYear"), Out.DayOfYear);
		const FObj Sun = Child(O, TEXT("sun"));
		Get(Sun, TEXT("lat"), Out.SunLatitude);
		Get(Sun, TEXT("lon"), Out.SunLongitude);
	}

	void ReadEvent(const FObj& O, FECEvent& Out)
	{
		Get(O, TEXT("id"), Out.Id);
		Get(O, TEXT("type"), Out.Type);
		Get(O, TEXT("category"), Out.Category);
		Get(O, TEXT("name"), Out.Name);
		Get(O, TEXT("lat"), Out.Latitude);
		Get(O, TEXT("lon"), Out.Longitude);
		Get(O, TEXT("country"), Out.Country);
		Get(O, TEXT("startTick"), Out.StartTick);
		Get(O, TEXT("endTick"), Out.EndTick);
		Get(O, TEXT("phase"), Out.Phase);
		Get(O, TEXT("phaseTick"), Out.PhaseTick);
		Get(O, TEXT("severity"), Out.Severity);
		Get(O, TEXT("radiusKm"), Out.RadiusKm);
		Get(O, TEXT("causeId"), Out.CauseId);
		Get(O, TEXT("rootId"), Out.RootId);

		const FObj Params = Child(O, TEXT("params"));
		if (Params.IsValid())
		{
			Out.NumberParams.Reset();
			Out.TextParams.Reset();
			ReadNumbers(Params, Out.NumberParams);
			for (const auto& Pair : Params->Values)
			{
				if (Pair.Value.IsValid() && Pair.Value->Type == EJson::String) { Out.TextParams.Add(FName(*Pair.Key), Pair.Value->AsString()); }
			}
		}
		const FObj Impact = Child(O, TEXT("impact"));
		Get(Impact, TEXT("deaths"), Out.Impact.Deaths);
		Get(Impact, TEXT("injured"), Out.Impact.Injured);
		Get(Impact, TEXT("displaced"), Out.Impact.Displaced);
		Get(Impact, TEXT("lossUsd"), Out.Impact.LossUsd);
		Get(Impact, TEXT("affected"), Out.Impact.Affected);
		Get(Impact, TEXT("cities"), Out.Impact.Cities);

		if (O.IsValid() && O->HasField(FString(TEXT("threats"))))
		{
			Out.Threats.Reset();
			for (const FObj& T : Children(O, TEXT("threats")))
			{
				FECThreat& Threat = Out.Threats.AddDefaulted_GetRef();
				Get(T, TEXT("city"), Threat.City);
				Get(T, TEXT("eta"), Threat.EtaTick);
				Get(T, TEXT("level"), Threat.Level);
				Get(T, TEXT("hazard"), Threat.Hazard);
			}
		}
		const TArray<TSharedPtr<FJsonValue>>* Track = nullptr;
		if (O.IsValid() && O->TryGetArrayField(FString(TEXT("track")), Track))
		{
			Out.Track.Reset(Track->Num());
			for (const TSharedPtr<FJsonValue>& P : *Track)
			{
				const TArray<TSharedPtr<FJsonValue>>* Pair = nullptr;
				if (P.IsValid() && P->TryGetArray(Pair) && Pair->Num() >= 2) { Out.Track.Add(FVector2D((*Pair)[0]->AsNumber(), (*Pair)[1]->AsNumber())); }
			}
		}
	}

	void ReadCityState(const FObj& O, FECCityState& Out)
	{
		Get(O, TEXT("id"), Out.Id);
		Get(O, TEXT("pop"), Out.Population);
		Get(O, TEXT("deaths"), Out.Deaths);
		Get(O, TEXT("injured"), Out.Injured);
		Get(O, TEXT("displaced"), Out.Displaced);
		Get(O, TEXT("evacuated"), Out.Evacuated);
		Get(O, TEXT("alert"), Out.Alert);
		Get(O, TEXT("damage"), Out.Damage);
		Get(O, TEXT("power"), Out.Power);
		Get(O, TEXT("comms"), Out.Comms);
		Get(O, TEXT("water"), Out.Water);
		Get(O, TEXT("transport"), Out.Transport);
		Get(O, TEXT("health"), Out.Health);
		Get(O, TEXT("lastEvent"), Out.LastEvent);
		for (const TCHAR* Key : { TEXT("powerInt"), TEXT("commsInt"), TEXT("waterInt"), TEXT("transportInt"), TEXT("healthInt") })
		{
			double V = 0.0;
			if (O.IsValid() && O->TryGetNumberField(FString(Key), V)) { Out.Extra.Add(FName(Key), V); }
		}
	}

	void ReadCityInfo(const FObj& O, FECCityInfo& Out)
	{
		Get(O, TEXT("id"), Out.Id);
		Get(O, TEXT("name"), Out.Name);
		Get(O, TEXT("nameHu"), Out.NameHu);
		Get(O, TEXT("country"), Out.Country);
		Get(O, TEXT("lat"), Out.Latitude);
		Get(O, TEXT("lon"), Out.Longitude);
		Get(O, TEXT("pop"), Out.Population);
		Get(O, TEXT("popStatic"), Out.Population);
		Get(O, TEXT("capital"), Out.bCapital);
		Get(O, TEXT("coastal"), Out.bCoastal);
		Get(O, TEXT("elev"), Out.ElevationM);
		Get(O, TEXT("elevM"), Out.ElevationM);
	}

	void ReadEffects(const FObj& O, FECEffects& Out)
	{
		Get(O, TEXT("kind"), Out.Kind);
		Get(O, TEXT("intensity"), Out.Intensity);
		Get(O, TEXT("phaseWeight"), Out.PhaseWeight);
		Get(O, TEXT("ageTicks"), Out.AgeTicks);
		Get(O, TEXT("distKm"), Out.DistKm);
		Get(O, TEXT("bearingDeg"), Out.BearingDeg);
		ReadNumbers(Child(O, TEXT("values")), Out.Values);
	}

	void ReadTerrain(const FObj& O, FECTerrainPatch& Out)
	{
		Get(O, TEXT("n"), Out.N);
		Get(O, TEXT("sizeKm"), Out.SizeKm);
		Get(O, TEXT("elevationM"), Out.ElevationM);
		Get(O, TEXT("land"), Out.Land);
		const FObj Detail = Child(O, TEXT("detail"));
		Get(Detail, TEXT("reliefM"), Out.ReliefM);
		Get(Detail, TEXT("ruggedness"), Out.Ruggedness);
		if (Out.N < 2 || Out.ElevationM.Num() != Out.N * Out.N || Out.Land.Num() != Out.N * Out.N) { Out = FECTerrainPatch(); }
	}

	static FVector ReadPoint(const FObj& O, const TCHAR* Key)
	{
		TArray<double> P;
		Get(O, Key, P);
		return P.Num() >= 3 ? FVector(P[0], P[1], P[2]) : FVector::ZeroVector;
	}

	void ReadLocalScene(const FObj& O, FECSceneState& Out)
	{
		Out = FECSceneState();
		ReadSource(O, Out.Source);
		Out.Disclaimer = ReadDisclaimer(O);
		Get(O, TEXT("tick"), Out.Tick);
		Get(O, TEXT("seaLevelM"), Out.SeaLevelM);
		Get(O, TEXT("focusEventId"), Out.FocusEventId);

		const FObj Time = Child(O, TEXT("time"));
		Get(Time, TEXT("date"), Out.DateIso);
		const FObj Sun = Child(Time, TEXT("sunLocal"));
		Get(Sun, TEXT("elevationDeg"), Out.SunElevationDeg);
		Get(Sun, TEXT("azimuthDeg"), Out.SunAzimuthDeg);

		const FObj Origin = Child(O, TEXT("origin"));
		Get(Origin, TEXT("lat"), Out.OriginLat);
		Get(Origin, TEXT("lon"), Out.OriginLon);
		Get(Origin, TEXT("radiusKm"), Out.RadiusKm);
		Get(Child(Origin, TEXT("nearestCity")), TEXT("nameHu"), Out.PlaceName);

		const FObj Terrain = Child(O, TEXT("terrain"));
		Get(Terrain, TEXT("ref"), Out.TerrainRef);
		Get(Terrain, TEXT("path"), Out.TerrainPath);

		const FObj Weather = Child(O, TEXT("weather"));
		Get(Weather, TEXT("tempC"), Out.TempC);
		Get(Weather, TEXT("precipMmDay"), Out.PrecipMmDay);
		Get(Weather, TEXT("snowCm"), Out.SnowCm);
		Get(Weather, TEXT("windMs"), Out.WindMs);
		Get(Weather, TEXT("windFromDeg"), Out.WindFromDeg);
		Get(Weather, TEXT("cloudCoverHint"), Out.CloudCover);
		const FObj Sky = Child(O, TEXT("sky"));
		Get(Sky, TEXT("sunlight"), Out.Sunlight);
		Get(Sky, TEXT("smoke"), Out.Smoke);
		Get(Sky, TEXT("ashAir"), Out.AshAir);
		Get(Sky, TEXT("ashMm"), Out.AshMm);
		Get(Sky, TEXT("aurora"), Out.Aurora);

		for (const FObj& C : Children(O, TEXT("cities")))
		{
			FECSceneCity& City = Out.Cities.AddDefaulted_GetRef();
			ReadCityInfo(C, City.Info);
			ReadCityState(C, City.State);
			Get(C, TEXT("eastKm"), City.EastKm);
			Get(C, TEXT("northKm"), City.NorthKm);
			Get(C, TEXT("floodM"), City.FloodM);
			Get(C, TEXT("fire"), City.Fire);
			Get(C, TEXT("smoke"), City.Smoke);
			Get(C, TEXT("ashMm"), City.AshMm);
		}
		for (const FObj& E : Children(O, TEXT("events")))
		{
			FECSceneEvent& Event = Out.Events.AddDefaulted_GetRef();
			ReadEvent(E, Event.Event);
			Get(E, TEXT("eastKm"), Event.EastKm);
			Get(E, TEXT("northKm"), Event.NorthKm);
			ReadEffects(Child(E, TEXT("effects")), Event.Effects);
		}
		for (const FObj& R : Children(O, TEXT("cameras")))
		{
			FECCameraRig& Rig = Out.Cameras.AddDefaulted_GetRef();
			Get(R, TEXT("mode"), Rig.Mode);
			Rig.Position = ReadPoint(R, TEXT("pos"));
			Rig.LookAt = ReadPoint(R, TEXT("lookAt"));
			Get(R, TEXT("focalLengthMm"), Rig.FocalLengthMm);
			Get(R, TEXT("move"), Rig.Move);
			Get(R, TEXT("orbitRadiusKm"), Rig.OrbitRadiusKm);
			Get(R, TEXT("orthoWidthKm"), Rig.OrthoWidthKm);
			Get(R, TEXT("snapToGround"), Rig.bSnapToGround);
			FString Projection;
			Get(R, TEXT("projection"), Projection);
			Rig.bOrthographic = Projection == TEXT("orthographic");
		}
	}

	bool DecodeField(const FObj& O, int32& W, int32& H, TArray<float>& Out)
	{
		FString Encoding, Data;
		double Offset = 0.0, Scale = 1.0, Value = 0.0;
		W = H = 0;
		Get(O, TEXT("w"), W);
		Get(O, TEXT("h"), H);
		Get(O, TEXT("enc"), Encoding);
		if (W <= 0 || H <= 0) { return false; }
		const int32 Count = W * H;
		if (Encoding == TEXT("const"))
		{
			Get(O, TEXT("value"), Value);
			Out.Init(static_cast<float>(Value), Count);
			return true;
		}
		Get(O, TEXT("offset"), Offset);
		Get(O, TEXT("scale"), Scale);
		Get(O, TEXT("data"), Data);
		TArray<uint8> Bytes;
		const bool bWide = Encoding == TEXT("u16le");
		if (!FBase64::Decode(Data, Bytes) || Bytes.Num() != Count * (bWide ? 2 : 1)) { return false; }
		Out.SetNumUninitialized(Count);
		for (int32 i = 0; i < Count; ++i)
		{
			const int32 Sample = bWide ? Bytes[2 * i] | (Bytes[2 * i + 1] << 8) : Bytes[i];
			Out[i] = static_cast<float>(Offset + Scale * Sample);
		}
		return true;
	}
}
