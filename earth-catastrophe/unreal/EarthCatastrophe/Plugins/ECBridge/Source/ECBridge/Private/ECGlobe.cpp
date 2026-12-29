#include "ECGlobe.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/TextRenderComponent.h"
#include "ECBridgeSubsystem.h"
#include "ECGeo.h"
#include "Engine/GameInstance.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "ProceduralMeshComponent.h"

AECGlobe::AECGlobe()
{
	PrimaryActorTick.bCanEverTick = false;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Surface = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("Surface"));
	Surface->SetupAttachment(RootComponent);
	Markers = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("Markers"));
	Markers->SetupAttachment(RootComponent);
	Markers->SetMobility(EComponentMobility::Movable);
	Markers->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Sun = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("Sun"));
	Sun->SetupAttachment(RootComponent);
	Sun->SetMobility(EComponentMobility::Movable);
	Sun->SetIntensity(8.f);
	Label = CreateDefaultSubobject<UTextRenderComponent>(TEXT("SimulationLabel"));
	Label->SetupAttachment(RootComponent);
	Label->SetHorizontalAlignment(EHTA_Center);
	Label->SetWorldSize(90.f);
	Label->SetText(FText::FromString(TEXT("Fikt\u00EDv szimul\u00E1ci\u00F3 / Fictional simulation")));
}

void AECGlobe::BeginPlay()
{
	Super::BeginPlay();
	Label->SetRelativeLocation(FVector(0.0, 0.0, Radius * 1.25));
	UECBridgeSubsystem* Link = GetGameInstance() ? GetGameInstance()->GetSubsystem<UECBridgeSubsystem>() : nullptr;
	if (!Link) { return; }
	Link->OnElevation.AddDynamic(this, &AECGlobe::HandleElevation);
	Link->OnTimeChanged.AddDynamic(this, &AECGlobe::HandleTime);
	Link->OnConnectionChanged.AddDynamic(this, &AECGlobe::HandleConnection);
	Link->Connect();
}

void AECGlobe::EndPlay(const EEndPlayReason::Type Reason)
{
	if (UECBridgeSubsystem* Link = GetGameInstance() ? GetGameInstance()->GetSubsystem<UECBridgeSubsystem>() : nullptr)
	{
		Link->OnElevation.RemoveAll(this);
		Link->OnTimeChanged.RemoveAll(this);
		Link->OnConnectionChanged.RemoveAll(this);
	}
	Super::EndPlay(Reason);
}

void AECGlobe::HandleConnection(bool bConnected, const FString& Message)
{
	UECBridgeSubsystem* Link = GetGameInstance()->GetSubsystem<UECBridgeSubsystem>();
	if (bConnected && Link) { Link->RequestWorld(); }
}

void AECGlobe::HandleElevation(int32 Width, int32 Height, const TArray<float>& Values)
{
	// Grid cells are centred at -180 + (c + 0.5) * step, 90 - (r + 0.5) * step; row 0 = north.
	const auto At = [&](double Lat, double Lon)
	{
		const double C = (Lon + 180.0) / 360.0 * Width - 0.5, R = (90.0 - Lat) / 180.0 * Height - 0.5;
		const int32 C0 = FMath::FloorToInt32(C), R0 = FMath::FloorToInt32(R);
		const auto V = [&](int32 Row, int32 Col) { return static_cast<double>(Values[FMath::Clamp(Row, 0, Height - 1) * Width + ((Col % Width) + Width) % Width]); };
		return FMath::Lerp(FMath::Lerp(V(R0, C0), V(R0, C0 + 1), C - C0), FMath::Lerp(V(R0 + 1, C0), V(R0 + 1, C0 + 1), C - C0), R - R0);
	};
	const int32 Cols = 360, Rows = 180;
	TArray<FVector> Vertices, Normals;
	TArray<FVector2D> UVs;
	TArray<FLinearColor> Colors;
	TArray<int32> Triangles;
	TArray<FProcMeshTangent> Tangents;
	for (int32 R = 0; R <= Rows; ++R)
	{
		for (int32 C = 0; C <= Cols; ++C)
		{
			const double Lat = 90.0 - 180.0 * R / Rows, Lon = -180.0 + 360.0 * C / Cols, E = At(Lat, Lon);
			Vertices.Add(UECGeo::GlobePosition(Lat, Lon, Radius * (1.0 + Relief * FMath::Max(0.0, E) / 6371000.0)));
			Normals.Add(UECGeo::GlobePosition(Lat, Lon, 1.0));
			UVs.Add(FVector2D(static_cast<double>(C) / Cols, static_cast<double>(R) / Rows));
			const FLinearColor Land = FMath::Lerp(FLinearColor(0.07f, 0.12f, 0.04f), FLinearColor(0.3f, 0.24f, 0.16f), static_cast<float>(FMath::Clamp(E / 2500.0, 0.0, 1.0)));
			const FLinearColor Water = FMath::Lerp(FLinearColor(0.03f, 0.13f, 0.2f), FLinearColor(0.005f, 0.02f, 0.06f), static_cast<float>(FMath::Clamp(-E / 5000.0, 0.0, 1.0)));
			Colors.Add(E > 0.0 ? Land : Water);
		}
	}
	for (int32 R = 0; R < Rows; ++R)
	{
		for (int32 C = 0; C < Cols; ++C)
		{
			// Same winding as AECTerrain: north-west, south-west, north-east seen from outside.
			const int32 NW = R * (Cols + 1) + C, NE = NW + 1, SW = NW + Cols + 1, SE = SW + 1;
			Triangles.Append({ NW, SW, NE, NE, SW, SE });
		}
	}
	Surface->ClearAllMeshSections();
	Surface->CreateMeshSection_LinearColor(0, Vertices, Triangles, Normals, UVs, Colors, Tangents, false);
	Surface->SetMaterial(0, UECGeo::Material(TEXT("M_EC_Ground")));
}

void AECGlobe::HandleTime(const FECTime& Time)
{
	Sun->SetWorldRotation((-UECGeo::GlobePosition(Time.SunLatitude, Time.SunLongitude, 1.0)).Rotation());
	const UECBridgeSubsystem* Link = GetGameInstance()->GetSubsystem<UECBridgeSubsystem>();
	if (!Markers->GetStaticMesh())
	{
		Markers->SetStaticMesh(UECGeo::BasicShape(TEXT("Sphere")));
		Markers->SetMaterial(0, UECGeo::Material(TEXT("M_EC_Fire")));
	}
	Markers->ClearInstances();
	for (const FECEvent& Event : Link->GetEvents())
	{
		const double Size = Radius * (0.012 + 0.05 * Event.Severity) / 50.0; // the sphere has a radius of 50 cm
		Markers->AddInstance(FTransform(FRotator::ZeroRotator, UECGeo::GlobePosition(Event.Latitude, Event.Longitude, Radius * 1.01), FVector(Size)));
	}
}
