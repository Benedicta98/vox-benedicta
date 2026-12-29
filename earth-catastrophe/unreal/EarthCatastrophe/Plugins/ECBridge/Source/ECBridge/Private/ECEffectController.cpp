#include "ECEffectController.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "ECGeo.h"
#include "ECTerrain.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"

AECEffectController::AECEffectController()
{
	PrimaryActorTick.bCanEverTick = false;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

TSubclassOf<AECEffectController> AECEffectController::ClassFor(FName Kind)
{
	if (Kind == TEXT("earthquake")) { return AECEarthquakeController::StaticClass(); }
	if (Kind == TEXT("flood") || Kind == TEXT("tsunami")) { return AECFloodController::StaticClass(); }
	if (Kind == TEXT("cyclone")) { return AECCycloneController::StaticClass(); }
	if (Kind == TEXT("volcano")) { return AECVolcanoController::StaticClass(); }
	if (Kind == TEXT("wildfire")) { return AECWildfireController::StaticClass(); }
	return nullptr;
}

UInstancedStaticMeshComponent* AECEffectController::MakeInstances(const TCHAR* Name)
{
	UInstancedStaticMeshComponent* Component = CreateDefaultSubobject<UInstancedStaticMeshComponent>(Name);
	Component->SetupAttachment(RootComponent);
	Component->SetMobility(EComponentMobility::Movable);
	Component->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	return Component;
}

UMaterialInstanceDynamic* AECEffectController::Dress(UInstancedStaticMeshComponent* Component, const TCHAR* Shape, const TCHAR* MaterialName)
{
	if (!Component->GetStaticMesh())
	{
		Component->SetStaticMesh(UECGeo::BasicShape(Shape));
		Component->SetMaterial(0, UMaterialInstanceDynamic::Create(UECGeo::Material(MaterialName), this));
	}
	return Cast<UMaterialInstanceDynamic>(Component->GetMaterial(0));
}

void AECEffectController::Place(UInstancedStaticMeshComponent* Component, const TArray<FTransform>& Transforms)
{
	if (Transforms.Num() > 0 && Component->GetInstanceCount() == Transforms.Num())
	{
		Component->BatchUpdateInstancesTransforms(0, Transforms, false, true, true);
		return;
	}
	Component->ClearInstances();
	if (Transforms.Num() > 0) { Component->AddInstances(Transforms, false); }
}

FTransform AECEffectController::Puff(const FVector& Location, double SizeM, int32 Seed, double Flatten)
{
	const double S = SizeM * (0.8 + 0.4 * UECGeo::Hash(Seed, 11));
	return FTransform(FRotator(0.0, 360.0 * UECGeo::Hash(Seed, 12), 0.0), Location, FVector(S, S * (0.75 + 0.25 * UECGeo::Hash(Seed, 13)), S * Flatten));
}

// ---------------------------------------------------------------- earthquake

AECEarthquakeController::AECEarthquakeController()
{
	Dust = MakeInstances(TEXT("Dust"));
}

/** 0..1 envelope of the strong motion: quick rise at the S wave, exponential tail. */
static double QuakeEnvelope(const FECFrame& Frame)
{
	const double T = Frame.SinceStart - Frame.Event.Effects.Get(TEXT("sWaveDelayS"));
	const double Duration = FMath::Max(2.0, Frame.Event.Effects.Get(TEXT("strongMotionS"), 20.0));
	if (T < 0.0) { return 0.0; }
	const double Rise = FMath::Min(1.0, T / 2.0);
	return T < Duration ? Rise : Rise * FMath::Exp(-4.0 * (T - Duration) / Duration);
}

FVector AECEarthquakeController::GroundMotion(const FECFrame& Frame) const
{
	const double Pga = Frame.Event.Effects.Get(TEXT("pgaG"));
	const double T = Frame.SinceStart;
	// P wave: weak vertical rattle before the strong motion.
	const double P = T > Frame.Event.Effects.Get(TEXT("pWaveDelayS")) ? 0.08 : 0.0;
	const double S = QuakeEnvelope(Frame);
	if (T > 3600.0 || Pga <= 0.0) { return FVector::ZeroVector; }
	// Displacement of a 1.5 Hz oscillation with the simulated peak acceleration, at most 25 cm.
	const double Cm = FMath::Min(25.0, Pga * 981.0 / FMath::Square(2.0 * UE_DOUBLE_PI * 1.5));
	const auto Wave = [T](double Hz, double Phase) { return FMath::Sin(2.0 * UE_DOUBLE_PI * Hz * T + Phase); };
	return Cm * FVector(
		S * (0.7 * Wave(1.5, 0.0) + 0.4 * Wave(3.7, 1.3) + 0.2 * Wave(7.1, 2.1)),
		S * (0.7 * Wave(1.2, 0.8) + 0.4 * Wave(4.3, 0.2) + 0.2 * Wave(6.3, 4.0)),
		(0.4 * S + P) * (Wave(5.1, 0.5) + 0.5 * Wave(9.7, 1.9)));
}

void AECEarthquakeController::Show(const FECFrame& Frame)
{
	UMaterialInstanceDynamic* Material = Dress(Dust, TEXT("Sphere"), TEXT("M_EC_Smoke"));
	TArray<FTransform> Puffs;
	const double T = Frame.SinceStart - Frame.Event.Effects.Get(TEXT("sWaveDelayS"));
	const double Fade = FMath::Clamp(T / 15.0, 0.0, 1.0) * FMath::Clamp(1.0 - T / 1800.0, 0.0, 1.0);
	if (Fade > 0.0)
	{
		for (const FECSceneCity& City : Frame.Scene.Cities)
		{
			const int32 Count = FMath::Clamp(FMath::RoundToInt32(City.State.Damage * 400.f), 0, 120);
			const double Radius = 1.2 * FMath::Sqrt(FMath::Max(City.Info.Population, 1.0) / 1.0e6) + 0.4;
			for (int32 K = 0; K < Count; ++K)
			{
				const int32 Key = City.Info.Id * 131 + K;
				const double R = Radius * FMath::Sqrt(UECGeo::Hash(Key, 1)), A = 2.0 * UE_DOUBLE_PI * UECGeo::Hash(Key, 2);
				const double East = City.EastKm + R * FMath::Cos(A), North = City.NorthKm + R * FMath::Sin(A);
				Puffs.Add(Puff(UECGeo::LocalToWorld(East, North, Frame.Terrain.HeightM(East, North) + 15.0), 40.0 + 60.0 * Fade, Key, 0.6));
			}
		}
	}
	if (Material)
	{
		Material->SetScalarParameterValue(TEXT("Opacity"), static_cast<float>(0.45 * Fade));
		Material->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.42f, 0.36f, 0.28f));
	}
	Place(Dust, Puffs);
}

// ---------------------------------------------------------------- flood and tsunami

AECFloodController::AECFloodController()
{
	Water = MakeInstances(TEXT("Water"));
	Water->SetCastShadow(false);
	Foam = MakeInstances(TEXT("Foam"));
}

void AECFloodController::Show(const FECFrame& Frame)
{
	Dress(Water, TEXT("Cylinder"), TEXT("M_EC_FloodWater"));
	Dress(Foam, TEXT("Cube"), TEXT("M_EC_Foam"));
	const FECEffects& X = Frame.Event.Effects;
	const bool bTsunami = X.Kind == TEXT("tsunami");

	// One sheet of water per flooded city, level with the simulated depth above its centre:
	// lower ground around it drowns, higher ground stays dry.
	TArray<FTransform> Sheets;
	const auto AddSheet = [&](double East, double North, double DepthM, double RadiusKm)
	{
		const double Surface = FMath::Max(Frame.Terrain.HeightM(East, North), Frame.Scene.SeaLevelM) + DepthM;
		Sheets.Add(FTransform(FRotator::ZeroRotator, UECGeo::LocalToWorld(East, North, Surface - 25.0), FVector(RadiusKm * 2000.0, RadiusKm * 2000.0, 50.0)));
	};
	for (const FECSceneCity& City : Frame.Scene.Cities)
	{
		if (City.FloodM > 0.02f) { AddSheet(City.EastKm, City.NorthKm, City.FloodM, 2.0 + 3.0 * FMath::Sqrt(FMath::Max(City.Info.Population, 1.0) / 1.0e6)); }
	}
	const double Depth = FMath::Max(X.Get(TEXT("waterM")), X.Get(TEXT("depthM")));
	if (Sheets.Num() == 0 && Depth > 0.02) { AddSheet(0.0, 0.0, Depth, FMath::Min(5.0, Frame.Terrain.HalfSizeKm())); }
	Place(Water, Sheets);

	// Wave front: an arc of foam where the simulated front crosses the open sea of the scene.
	TArray<FTransform> Crests;
	const double Front = X.Get(TEXT("frontRadiusKm")), Half = Frame.Terrain.HalfSizeKm();
	if (bTsunami && Front > 0.0 && FMath::Abs(Front - X.DistKm) < Half)
	{
		const double ToScene = FMath::Atan2(-Frame.Event.NorthKm, -Frame.Event.EastKm);
		const double Span = X.DistKm > Half ? 1.5 * Half / X.DistKm : UE_DOUBLE_PI;
		const double Height = FMath::Clamp(X.Get(TEXT("sourceAmplitudeM"), 1.0), 0.5, 30.0);
		const int32 Count = 240;
		const double Length = 2.0 * Span * Front * 1000.0 / Count;
		for (int32 K = 0; K < Count; ++K)
		{
			const double A = ToScene + Span * (2.0 * (K + 0.5) / Count - 1.0);
			const double East = Frame.Event.EastKm + Front * FMath::Cos(A), North = Frame.Event.NorthKm + Front * FMath::Sin(A);
			if (FMath::Max(FMath::Abs(East), FMath::Abs(North)) > Half || Frame.Terrain.HeightM(East, North) > 0.0) { continue; }
			const double Bearing = 90.0 - FMath::RadiansToDegrees(A);
			Crests.Add(FTransform(FRotator(0.0, Bearing, 0.0), UECGeo::LocalToWorld(East, North, Frame.Scene.SeaLevelM), FVector(60.0, 1.1 * Length, 2.0 * Height * (0.8 + 0.2 * UECGeo::Hash(K, 3)))));
		}
	}
	Place(Foam, Crests);
}

// ---------------------------------------------------------------- tropical cyclone

AECCycloneController::AECCycloneController()
{
	Bands = MakeInstances(TEXT("Bands"));
}

void AECCycloneController::Show(const FECFrame& Frame)
{
	UMaterialInstanceDynamic* Material = Dress(Bands, TEXT("Sphere"), TEXT("M_EC_Smoke"));
	const FECEffects& X = Frame.Event.Effects;
	const double Eye = FMath::Max(8.0, X.Get(TEXT("eyewallRadiusKm"), 30.0));
	const double Outer = FMath::Max(3.0 * Eye, X.Get(TEXT("galeRadiusKm"), 250.0));
	const double Spin = X.Get(TEXT("rotation"), 1.0) >= 0.0 ? 1.0 : -1.0; // +1 = anticlockwise (north)
	const double Strength = FMath::Clamp(X.Get(TEXT("maxWindMs")) / 70.0, 0.0, 1.0);
	// Angular speed of the wind at the eyewall, as simulated time passes.
	const double Turn = Frame.Scene.Tick * 3600.0 * X.Get(TEXT("maxWindMs")) / (Eye * 1000.0) * 0.1;

	TArray<FTransform> Puffs;
	const int32 Arms = 5, PerArm = 260;
	for (int32 Arm = 0; Arm < Arms; ++Arm)
	{
		for (int32 K = 0; K < PerArm; ++K)
		{
			const int32 Key = Arm * 4096 + K;
			const double S = (K + UECGeo::Hash(Key, 1)) / PerArm;
			const double R = Eye * FMath::Pow(Outer / Eye, S);
			// Logarithmic spiral: bands trail behind the rotation.
			const double A = Spin * (Turn - 1.9 * FMath::Loge(R / Eye)) + 2.0 * UE_DOUBLE_PI * Arm / Arms + 0.35 * (UECGeo::Hash(Key, 2) - 0.5);
			const double East = Frame.Event.EastKm + R * FMath::Cos(A), North = Frame.Event.NorthKm + R * FMath::Sin(A);
			const double Top = FMath::Lerp(13000.0, 6000.0, S);
			Puffs.Add(Puff(UECGeo::LocalToWorld(East, North, Top * (0.75 + 0.25 * UECGeo::Hash(Key, 3))), 1000.0 * R * FMath::Lerp(0.45, 0.22, S), Key, 5000.0 / (1000.0 * R * 0.45 + 5000.0)));
		}
	}
	if (Material)
	{
		Material->SetScalarParameterValue(TEXT("Opacity"), static_cast<float>(0.35 + 0.6 * Strength));
		Material->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.85f, 0.87f, 0.9f));
	}
	Place(Bands, Puffs);
}

// ---------------------------------------------------------------- volcano

AECVolcanoController::AECVolcanoController()
{
	Plume = MakeInstances(TEXT("Plume"));
	Lava = MakeInstances(TEXT("Lava"));
	Lava->SetCastShadow(false);
	Glow = CreateDefaultSubobject<UPointLightComponent>(TEXT("Glow"));
	Glow->SetupAttachment(RootComponent);
	Glow->SetMobility(EComponentMobility::Movable);
	Glow->SetIntensityUnits(ELightUnits::Candelas);
	Glow->SetLightColor(FLinearColor(1.f, 0.28f, 0.06f));
	Glow->SetIntensity(0.f);
}

void AECVolcanoController::Show(const FECFrame& Frame)
{
	UMaterialInstanceDynamic* Material = Dress(Plume, TEXT("Sphere"), TEXT("M_EC_Smoke"));
	Dress(Lava, TEXT("Sphere"), TEXT("M_EC_Fire"));
	const FECEffects& X = Frame.Event.Effects;
	const double East = Frame.Event.EastKm, North = Frame.Event.NorthKm;
	const double Vent = Frame.Terrain.HeightM(East, North), Top = X.Get(TEXT("plumeKm")) * 1000.0;
	const FVector Drift = UECGeo::Bearing(X.Get(TEXT("driftToDeg")));
	const double DriftMs = X.Get(TEXT("driftMs"));

	TArray<FTransform> Puffs, Embers;
	if (Top > 50.0)
	{
		const int32 Column = 320, Umbrella = 380;
		const double RiseS = FMath::Max(60.0, Top / 60.0); // time to rise at about 60 m/s
		const double Phase = FMath::Frac(Frame.Seconds / 40.0);
		for (int32 K = 0; K < Column; ++K)
		{
			const double H = FMath::Frac((K + UECGeo::Hash(K, 1)) / Column + Phase); // rising material
			const double Width = 150.0 + 0.16 * Top * FMath::Pow(H, 0.8);
			const double A = 2.0 * UE_DOUBLE_PI * UECGeo::Hash(K, 2), R = 0.35 * Width * FMath::Sqrt(UECGeo::Hash(K, 3));
			const FVector Offset = Drift * (DriftMs * RiseS * H * H * 0.5) + FVector(FMath::Cos(A), FMath::Sin(A), 0.0) * R;
			Puffs.Add(Puff(UECGeo::LocalToWorld(East, North, Vent + H * Top) + Offset * 100.0, Width * 0.7, K));
		}
		for (int32 K = 0; K < Umbrella; ++K)
		{
			// The ash cloud spreads at the top and is carried downwind.
			const double D = FMath::Sqrt(UECGeo::Hash(K, 4)), A = 2.0 * UE_DOUBLE_PI * UECGeo::Hash(K, 5);
			const double Spread = Top * (0.35 + 0.9 * D);
			const FVector Offset = Drift * (D * Top * FMath::Clamp(DriftMs / 12.0, 0.2, 2.5)) + FVector(FMath::Cos(A), FMath::Sin(A), 0.0) * (0.5 * Spread * D);
			Puffs.Add(Puff(UECGeo::LocalToWorld(East, North, Vent + Top * (0.92 + 0.12 * UECGeo::Hash(K, 6))) + Offset * 100.0, 0.3 * Top * (0.6 + 0.4 * D), K + 5000, 0.35));
		}
	}
	const double Rate = X.Get(TEXT("eruptionRateM3s"));
	const double Heat = Rate > 0.0 ? FMath::Clamp(FMath::LogX(10.0, 1.0 + Rate) / 5.0, 0.0, 1.0) : 0.0;
	if (Heat > 0.0)
	{
		for (int32 K = 0; K < 60; ++K)
		{
			const double T = FMath::Frac(Frame.Seconds / 9.0 + UECGeo::Hash(K, 7)) * 9.0; // ballistic arc of 9 s
			const double A = 2.0 * UE_DOUBLE_PI * UECGeo::Hash(K, 8), V = 10.0 + 25.0 * UECGeo::Hash(K, 9);
			const FVector Offset(FMath::Cos(A) * V * T, FMath::Sin(A) * V * T, 44.0 * T - 0.5 * 9.81 * T * T);
			Embers.Add(Puff(UECGeo::LocalToWorld(East, North, Vent + 10.0) + Offset * 100.0, 3.0 + 9.0 * Heat, K));
		}
		Embers.Add(FTransform(FRotator::ZeroRotator, UECGeo::LocalToWorld(East, North, Vent), FVector(220.0, 220.0, 30.0)));
	}
	if (Material)
	{
		Material->SetScalarParameterValue(TEXT("Opacity"), 0.95f);
		Material->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.12f, 0.11f, 0.105f));
	}
	Glow->SetWorldLocation(UECGeo::LocalToWorld(East, North, Vent + 150.0));
	Glow->SetAttenuationRadius(600000.f);
	Glow->SetIntensity(static_cast<float>(4.0e6 * Heat * (0.85 + 0.15 * FMath::Sin(Frame.Seconds * 7.3) * FMath::Sin(Frame.Seconds * 3.1))));
	Place(Plume, Puffs);
	Place(Lava, Embers);
}

// ---------------------------------------------------------------- wildfire

AECWildfireController::AECWildfireController()
{
	Flames = MakeInstances(TEXT("Flames"));
	Flames->SetCastShadow(false);
	Smoke = MakeInstances(TEXT("Smoke"));
	Scar = MakeInstances(TEXT("Scar"));
	Scar->SetCastShadow(false);
	Glow = CreateDefaultSubobject<UPointLightComponent>(TEXT("Glow"));
	Glow->SetupAttachment(RootComponent);
	Glow->SetMobility(EComponentMobility::Movable);
	Glow->SetIntensityUnits(ELightUnits::Candelas);
	Glow->SetLightColor(FLinearColor(1.f, 0.4f, 0.1f));
	Glow->SetIntensity(0.f);
}

void AECWildfireController::Show(const FECFrame& Frame)
{
	Dress(Flames, TEXT("Cone"), TEXT("M_EC_Fire"));
	Dress(Scar, TEXT("Sphere"), TEXT("M_EC_Scar"));
	UMaterialInstanceDynamic* Material = Dress(Smoke, TEXT("Sphere"), TEXT("M_EC_Smoke"));
	const FECEffects& X = Frame.Event.Effects;
	const double Radius = FMath::Sqrt(FMath::Max(0.0, X.Get(TEXT("areaKm2"))) / UE_DOUBLE_PI);
	const double SpreadDeg = X.Get(TEXT("spreadToDeg")), WindMs = X.Get(TEXT("windMs"));
	const FVector Downwind = UECGeo::Bearing(SpreadDeg);
	// "burning" is the share of the map cell on fire: 1 % already is a violent fire.
	const double Activity = FMath::Clamp(X.Get(TEXT("burning")) / 0.01, 0.0, 1.0);

	TArray<FTransform> Fires, Puffs, Burned;
	const auto Edge = [&](double A, double Share)
	{
		// Ellipse stretched along the spread direction with an uneven edge.
		const double Uneven = 1.0 + 0.18 * FMath::Sin(3.0 * A + Frame.Event.Event.Id) + 0.1 * FMath::Sin(7.0 * A);
		const double Along = Radius * 1.35 * FMath::Cos(A) * Uneven * Share, Across = Radius * 0.75 * FMath::Sin(A) * Uneven * Share;
		const FVector Side(-Downwind.Y, Downwind.X, 0.0);
		const FVector P = Downwind * Along + Side * Across; // X = north, Y = east
		return FVector2D(Frame.Event.EastKm + P.Y, Frame.Event.NorthKm + P.X);
	};
	if (Radius > 0.02)
	{
		for (int32 K = 0; K < 500; ++K)
		{
			const FVector2D P = Edge(2.0 * UE_DOUBLE_PI * UECGeo::Hash(K, 1), FMath::Sqrt(UECGeo::Hash(K, 2)));
			const double Size = 1000.0 * Radius * 0.14;
			const double Height = Frame.Terrain.HeightM(P.X, P.Y);
			if (Height > 0.0) { Burned.Add(FTransform(FRotator(0.0, 360.0 * UECGeo::Hash(K, 3), 0.0), UECGeo::LocalToWorld(P.X, P.Y, Height), FVector(Size, Size, 8.0))); }
		}
		const int32 Fronts = FMath::RoundToInt32(700.0 * Activity);
		for (int32 K = 0; K < Fronts; ++K)
		{
			const double A = 2.0 * UE_DOUBLE_PI * UECGeo::Hash(K, 4);
			const FVector2D P = Edge(A, 0.96 + 0.06 * UECGeo::Hash(K, 5));
			const double Ground = Frame.Terrain.HeightM(P.X, P.Y);
			if (Ground <= 0.0) { continue; }
			// The head of the fire burns highest.
			const double Flicker = 0.75 + 0.25 * FMath::Sin(Frame.Seconds * (6.0 + 5.0 * UECGeo::Hash(K, 6)) + K);
			const double High = (8.0 + 22.0 * (0.5 + 0.5 * FMath::Cos(A))) * Flicker;
			Fires.Add(FTransform(FRotator(-FMath::Min(45.0, 2.0 * WindMs), SpreadDeg, 0.0), UECGeo::LocalToWorld(P.X, P.Y, Ground + 0.45 * High), FVector(12.0, 12.0, High)));
		}
		const int32 Clouds = FMath::RoundToInt32(260.0 * FMath::Clamp(FMath::Max(Activity, X.Get(TEXT("smoke"))), 0.0, 1.0));
		for (int32 K = 0; K < Clouds; ++K)
		{
			const double H = FMath::Frac(UECGeo::Hash(K, 7) + Frame.Seconds / 60.0);
			const FVector2D P = Edge(2.0 * UE_DOUBLE_PI * UECGeo::Hash(K, 8), 0.9);
			const double Rise = 3000.0 * FMath::Pow(H, 0.7);
			const FVector Offset = Downwind * (FMath::Max(2.0, WindMs) * 500.0 * H);
			Puffs.Add(Puff(UECGeo::LocalToWorld(P.X, P.Y, Frame.Terrain.HeightM(P.X, P.Y) + 40.0 + Rise) + Offset * 100.0, 120.0 + 900.0 * H, K));
		}
	}
	if (Material)
	{
		Material->SetScalarParameterValue(TEXT("Opacity"), static_cast<float>(0.25 + 0.5 * Activity));
		Material->SetVectorParameterValue(TEXT("Color"), FLinearColor(0.3f, 0.27f, 0.25f));
	}
	const FVector2D Head = Edge(0.0, 1.0);
	Glow->SetWorldLocation(UECGeo::LocalToWorld(Head.X, Head.Y, Frame.Terrain.HeightM(Head.X, Head.Y) + 120.0));
	Glow->SetAttenuationRadius(400000.f);
	Glow->SetIntensity(static_cast<float>(1.0e6 * Activity * (0.85 + 0.15 * FMath::Sin(Frame.Seconds * 9.1))));
	Place(Scar, Burned);
	Place(Flames, Fires);
	Place(Smoke, Puffs);
}
