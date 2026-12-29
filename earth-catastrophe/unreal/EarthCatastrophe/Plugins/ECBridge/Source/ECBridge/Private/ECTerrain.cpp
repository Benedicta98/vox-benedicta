#include "ECTerrain.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "ECGeo.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ProceduralMeshComponent.h"

AECTerrain::AECTerrain()
{
	PrimaryActorTick.bCanEverTick = false;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));

	Ground = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("Ground"));
	Ground->SetupAttachment(RootComponent);

	Sea = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Sea"));
	Sea->SetupAttachment(RootComponent);
	Sea->SetMobility(EComponentMobility::Movable);
	Sea->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Sea->SetCastShadow(false);

	Buildings = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("Buildings"));
	Buildings->SetupAttachment(RootComponent);
	Buildings->SetMobility(EComponentMobility::Movable);
	Buildings->SetCollisionEnabled(ECollisionEnabled::NoCollision);

	LitBuildings = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("LitBuildings"));
	LitBuildings->SetupAttachment(RootComponent);
	LitBuildings->SetMobility(EComponentMobility::Movable);
	LitBuildings->SetCollisionEnabled(ECollisionEnabled::NoCollision);
}

double AECTerrain::PatchHeight(double EastKm, double NorthKm) const
{
	if (Patch.N < 2) { return 0.0; }
	const double Half = Patch.SizeKm * 0.5, Step = Patch.SizeKm / (Patch.N - 1);
	const double C = FMath::Clamp((EastKm + Half) / Step, 0.0, Patch.N - 1.0);
	const double R = FMath::Clamp((Half - NorthKm) / Step, 0.0, Patch.N - 1.0);
	const int32 C0 = FMath::Min(FMath::FloorToInt32(C), Patch.N - 2), R0 = FMath::Min(FMath::FloorToInt32(R), Patch.N - 2);
	const double Fc = C - C0, Fr = R - R0;
	const auto At = [this](int32 Row, int32 Col) { return static_cast<double>(Patch.ElevationM[Row * Patch.N + Col]); };
	return FMath::Lerp(FMath::Lerp(At(R0, C0), At(R0, C0 + 1), Fc), FMath::Lerp(At(R0 + 1, C0), At(R0 + 1, C0 + 1), Fc), Fr);
}

double AECTerrain::HeightM(double EastKm, double NorthKm) const
{
	const double Base = PatchHeight(EastKm, NorthKm);
	// Invented hills: none in towns, little near the shore, so that coast lines and towns stay where the data puts them.
	double Open = FMath::Clamp(FMath::Abs(Base) / 150.0, 0.0, 1.0);
	for (const FVector& Town : Towns)
	{
		const double D = FMath::Sqrt(FMath::Square(EastKm - Town.X) + FMath::Square(NorthKm - Town.Y));
		Open *= FMath::SmoothStep(Town.Z, 2.0 * Town.Z, D);
	}
	if (Open <= 0.0) { return Base; }
	double Noise = 0.0, Amplitude = 0.5, Length = FMath::Max(1.0, Patch.SizeKm / 12.0);
	for (int32 Octave = 0; Octave < 5; ++Octave)
	{
		Noise += Amplitude * FMath::PerlinNoise2D(FVector2D(EastKm / Length + 31.7 * Octave, NorthKm / Length - 17.3 * Octave));
		Amplitude *= 0.5;
		Length *= 0.5;
	}
	const double Scale = FMath::Min(0.35 * Patch.ReliefM * FMath::Clamp(Patch.Ruggedness, 0.05f, 1.f), 600.0);
	const double Height = Base + Noise * Scale * Open;
	return Base > 0.0 ? FMath::Max(Height, 1.0) : FMath::Min(Height, -1.0);
}

static FLinearColor GroundColor(double HeightM, double Slope, double Noise)
{
	if (HeightM < 0.0) { return FLinearColor(0.10f, 0.10f, 0.08f); }
	const FLinearColor Sand(0.36f, 0.30f, 0.20f), Grass(0.075f, 0.11f, 0.035f), Dry(0.17f, 0.15f, 0.07f), Rock(0.16f, 0.15f, 0.14f), Snow(0.8f, 0.82f, 0.86f);
	FLinearColor Color = FMath::Lerp(Grass, Dry, static_cast<float>(FMath::Clamp(0.5 + Noise, 0.0, 1.0)));
	Color = FMath::Lerp(Sand, Color, static_cast<float>(FMath::Clamp((HeightM - 2.0) / 6.0, 0.0, 1.0)));
	Color = FMath::Lerp(Color, Rock, static_cast<float>(FMath::Clamp((Slope - 0.35) / 0.3 + FMath::Max(0.0, HeightM - 1800.0) / 800.0, 0.0, 1.0)));
	return FMath::Lerp(Color, Snow, static_cast<float>(FMath::Clamp((HeightM - 3000.0) / 600.0, 0.0, 1.0)));
}

void AECTerrain::Build(const FECTerrainPatch& InPatch, const FECSceneState& Scene)
{
	if (InPatch.N < 2) { return; }
	Patch = InPatch;
	Towns.Reset();
	for (const FECSceneCity& C : Scene.Cities) { Towns.Add(FVector(C.EastKm, C.NorthKm, 1.5 + 3.0 * FMath::Sqrt(FMath::Max(C.Info.Population, 0.0) / 1.0e6))); }

	const int32 N = FMath::Clamp(Resolution, 33, 513);
	const double Half = HalfSizeKm(), Step = Patch.SizeKm / (N - 1), StepCm = Step * 100000.0;
	TArray<FVector> Vertices, Normals;
	TArray<FVector2D> UVs;
	TArray<FLinearColor> Colors;
	TArray<int32> Triangles;
	TArray<FProcMeshTangent> Tangents;
	Vertices.Reserve(N * N);
	Normals.Reserve(N * N);
	UVs.Reserve(N * N);
	Colors.Reserve(N * N);
	Triangles.Reserve((N - 1) * (N - 1) * 6);
	for (int32 Row = 0; Row < N; ++Row)
	{
		for (int32 Col = 0; Col < N; ++Col)
		{
			const double East = -Half + Col * Step, North = Half - Row * Step;
			Vertices.Add(UECGeo::LocalToWorld(East, North, HeightM(East, North)));
			UVs.Add(FVector2D(East, North));
		}
	}
	for (int32 Row = 0; Row < N; ++Row)
	{
		for (int32 Col = 0; Col < N; ++Col)
		{
			const auto Z = [&Vertices, N](int32 R, int32 C) { return Vertices[FMath::Clamp(R, 0, N - 1) * N + FMath::Clamp(C, 0, N - 1)].Z; };
			const double ToNorth = (Z(Row - 1, Col) - Z(Row + 1, Col)) / (2.0 * StepCm), ToEast = (Z(Row, Col + 1) - Z(Row, Col - 1)) / (2.0 * StepCm);
			Normals.Add(FVector(-ToNorth, -ToEast, 1.0).GetSafeNormal());
			const FVector2D UV = UVs[Row * N + Col];
			Colors.Add(GroundColor(Vertices[Row * N + Col].Z / 100.0, FMath::Sqrt(ToNorth * ToNorth + ToEast * ToEast), FMath::PerlinNoise2D(UV * 0.9)));
		}
	}
	// X = north, Y = east: same winding as the top face of UKismetProceduralMeshLibrary::GenerateBoxMesh.
	for (int32 Row = 0; Row + 1 < N; ++Row)
	{
		for (int32 Col = 0; Col + 1 < N; ++Col)
		{
			const int32 NW = Row * N + Col, NE = NW + 1, SW = NW + N, SE = SW + 1;
			Triangles.Append({ NW, SW, NE, NE, SW, SE });
		}
	}
	Ground->ClearAllMeshSections();
	Ground->CreateMeshSection_LinearColor(0, Vertices, Triangles, Normals, UVs, Colors, Tangents, false);
	GroundMaterial = UMaterialInstanceDynamic::Create(UECGeo::Material(TEXT("M_EC_Ground")), this);
	Ground->SetMaterial(0, GroundMaterial);

	Sea->SetStaticMesh(UECGeo::BasicShape(TEXT("Plane")));
	Sea->SetMaterial(0, UECGeo::Material(TEXT("M_EC_Water")));
	Sea->SetVisibility(Patch.ElevationM.ContainsByPredicate([](float E) { return E <= 0.f; })); // none in inland scenes
	Sea->SetRelativeScale3D(FVector(Patch.SizeKm * 1000.0 * 4.0, Patch.SizeKm * 1000.0 * 4.0, 1.0)); // the plane is 1 m wide

	Buildings->SetStaticMesh(UECGeo::BasicShape(TEXT("Cube")));
	Buildings->SetMaterial(0, UECGeo::Material(TEXT("M_EC_Building")));
	LitBuildings->SetStaticMesh(UECGeo::BasicShape(TEXT("Cube")));
	LitMaterial = UMaterialInstanceDynamic::Create(UECGeo::Material(TEXT("M_EC_BuildingLit")), this);
	LitBuildings->SetMaterial(0, LitMaterial);
	BuildCities(Scene);
	ApplyScene(Scene);
}

void AECTerrain::BuildCities(const FECSceneState& Scene)
{
	Plan.Reset();
	Shown.Reset();
	double Largest = 1.0;
	for (const FECSceneCity& C : Scene.Cities) { Largest = FMath::Max(Largest, C.Info.Population); }
	for (int32 I = 0; I < Scene.Cities.Num(); ++I)
	{
		const FECSceneCity& City = Scene.Cities[I];
		const double Radius = 1.2 * FMath::Sqrt(FMath::Max(City.Info.Population, 1.0) / 1.0e6) + 0.4;
		const int32 Count = FMath::Clamp(FMath::RoundToInt32(MaxBuildings * City.Info.Population / Largest), 30, FMath::Max(30, MaxBuildings));
		for (int32 K = 0; K < Count; ++K)
		{
			const int32 Key = City.Info.Id * 7919 + K;
			// Sunflower layout: even density, no overlapping rows.
			const double R = Radius * FMath::Sqrt((K + 0.5) / Count), A = K * 2.399963229728653;
			FBuilding B;
			B.City = I;
			B.EastKm = City.EastKm + R * FMath::Cos(A);
			B.NorthKm = City.NorthKm + R * FMath::Sin(A);
			B.GroundM = HeightM(B.EastKm, B.NorthKm);
			if (B.GroundM <= 0.5) { continue; }
			const double Centre = 1.0 - R / Radius;
			B.WidthM = 14.0 + 22.0 * UECGeo::Hash(Key, 1);
			B.HeightM = 6.0 + 12.0 * UECGeo::Hash(Key, 2) + 110.0 * FMath::Pow(Centre, 3.0) * UECGeo::Hash(Key, 3) * FMath::Min(1.0, City.Info.Population / 1.0e6);
			B.Yaw = 90.0 * UECGeo::Hash(Key, 4);
			B.Fragility = UECGeo::Hash(Key, 5);
			B.PowerRank = UECGeo::Hash(K / 25, City.Info.Id); // neighbouring blocks lose power together
			Plan.Add(B);
		}
	}
}

void AECTerrain::ApplyScene(const FECSceneState& Scene)
{
	Sea->SetRelativeLocation(FVector(0.0, 0.0, Scene.SeaLevelM * 100.0));
	if (GroundMaterial)
	{
		GroundMaterial->SetScalarParameterValue(TEXT("Ash"), FMath::Clamp(Scene.AshMm / 20.f, 0.f, 1.f));
		GroundMaterial->SetScalarParameterValue(TEXT("Snow"), FMath::Clamp(Scene.SnowCm / 10.f, 0.f, 1.f));
	}
	if (LitMaterial)
	{
		LitMaterial->SetScalarParameterValue(TEXT("Glow"), static_cast<float>(FMath::Clamp((4.0 - Scene.SunElevationDeg) / 8.0, 0.0, 1.0)));
	}
	TArray<float> Now;
	for (const FECSceneCity& C : Scene.Cities)
	{
		Now.Add(FMath::RoundToFloat(C.State.Damage * 500.f));
		Now.Add(FMath::RoundToFloat(C.State.Power * 100.f));
	}
	if (Now != Shown)
	{
		Shown = MoveTemp(Now);
		PlaceBuildings(Scene);
	}
}

void AECTerrain::PlaceBuildings(const FECSceneState& Scene)
{
	TArray<FTransform> Dark, Lit;
	for (const FBuilding& B : Plan)
	{
		if (!Scene.Cities.IsValidIndex(B.City)) { continue; }
		const FECCityState& State = Scene.Cities[B.City].State;
		const bool bFallen = B.Fragility < State.Damage;
		const double Height = bFallen ? FMath::Max(2.0, 0.22 * B.HeightM) : B.HeightM;
		const FRotator Rotation = bFallen ? FRotator(14.0 * (B.PowerRank - 0.5), B.Yaw, 18.0 * (UECGeo::Hash(FMath::RoundToInt32(B.WidthM * 100.0), 7) - 0.5)) : FRotator(0.0, B.Yaw, 0.0);
		const FTransform Transform(Rotation, UECGeo::LocalToWorld(B.EastKm, B.NorthKm, B.GroundM + 0.5 * Height - 0.5), FVector(B.WidthM * (bFallen ? 1.25 : 1.0), B.WidthM, Height));
		(bFallen || B.PowerRank >= State.Power ? Dark : Lit).Add(Transform);
	}
	Buildings->ClearInstances();
	Buildings->AddInstances(Dark, false);
	LitBuildings->ClearInstances();
	LitBuildings->AddInstances(Lit, false);
}
