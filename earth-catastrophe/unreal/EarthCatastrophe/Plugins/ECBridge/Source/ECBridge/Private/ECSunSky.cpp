#include "ECSunSky.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "ECGeo.h"

AECSunSky::AECSunSky()
{
	PrimaryActorTick.bCanEverTick = false;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));

	Sun = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("Sun"));
	Sun->SetupAttachment(RootComponent);
	Sun->SetMobility(EComponentMobility::Movable);
	Sun->SetAtmosphereSunLight(true);
	Sun->SetAtmosphereSunLightIndex(0);

	Night = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("Night"));
	Night->SetupAttachment(RootComponent);
	Night->SetMobility(EComponentMobility::Movable);
	Night->SetRelativeRotation(FRotator(-50.0, 200.0, 0.0));
	Night->SetIntensity(0.f);
	Night->SetLightColor(FLinearColor(0.6f, 0.72f, 1.f));
	Night->SetCastShadows(false);

	Atmosphere = CreateDefaultSubobject<USkyAtmosphereComponent>(TEXT("Atmosphere"));
	Atmosphere->SetupAttachment(RootComponent);

	SkyLight = CreateDefaultSubobject<USkyLightComponent>(TEXT("SkyLight"));
	SkyLight->SetupAttachment(RootComponent);
	SkyLight->SetMobility(EComponentMobility::Movable);
	SkyLight->bRealTimeCapture = true;

	Fog = CreateDefaultSubobject<UExponentialHeightFogComponent>(TEXT("Fog"));
	Fog->SetupAttachment(RootComponent);

	Clouds = CreateDefaultSubobject<UVolumetricCloudComponent>(TEXT("Clouds"));
	Clouds->SetupAttachment(RootComponent);
}

void AECSunSky::ApplyScene(const FECSceneState& Scene)
{
	const double Elevation = Scene.SunElevationDeg;
	Sun->SetWorldRotation(UECGeo::SunLightRotation(Elevation, Scene.SunAzimuthDeg));

	// Smoke, ash and cloud dim the sun; "sunlight" is the simulated share left by a global dust veil.
	const float Haze = FMath::Clamp(FMath::Max(Scene.Smoke, Scene.AshAir), 0.f, 1.f);
	const float Dim = FMath::Clamp(Scene.Sunlight, 0.f, 1.f) * (1.f - 0.9f * Haze) * (1.f - 0.75f * Scene.CloudCover);
	Sun->SetIntensity(Elevation > -6.0 ? 10.f * Dim : 0.f);
	Sun->SetLightColor(FMath::Lerp(FLinearColor::White, FLinearColor(1.f, 0.55f, 0.3f), Haze));
	Night->SetIntensity(0.12f * static_cast<float>(FMath::Clamp((2.0 - Elevation) / 8.0, 0.0, 1.0)));

	const FLinearColor Clear(0.45f, 0.55f, 0.7f), Ash(0.22f, 0.2f, 0.18f);
	const float Daylight = static_cast<float>(FMath::Clamp((Elevation + 6.0) / 16.0, 0.02, 1.0));
	Fog->SetFogDensity(0.0005f + 0.004f * FMath::Clamp(Scene.PrecipMmDay / 100.f, 0.f, 1.f) + 0.03f * Haze);
	Fog->SetFogHeightFalloff(0.02f);
	Fog->SetFogInscatteringColor(FMath::Lerp(Clear, Ash, Haze) * Daylight);

	Clouds->SetVisibility(Scene.CloudCover > 0.3f);
}
