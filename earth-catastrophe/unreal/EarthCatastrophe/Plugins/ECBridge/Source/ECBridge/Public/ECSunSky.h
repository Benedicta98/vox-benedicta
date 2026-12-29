// Sun, sky, haze and clouds of a scene, all taken from the simulated state.
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ECBridgeTypes.h"
#include "ECSunSky.generated.h"

class UDirectionalLightComponent;
class UExponentialHeightFogComponent;
class USkyAtmosphereComponent;
class USkyLightComponent;
class UVolumetricCloudComponent;

UCLASS()
class ECBRIDGE_API AECSunSky : public AActor
{
	GENERATED_BODY()

public:
	AECSunSky();

	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void ApplyScene(const FECSceneState& Scene);

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Earth Catastrophe")
	TObjectPtr<UDirectionalLightComponent> Sun;

	/** Weak fixed light so that a night scene stays readable; a camera aid, not simulated moonlight. */
	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Earth Catastrophe")
	TObjectPtr<UDirectionalLightComponent> Night;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Earth Catastrophe")
	TObjectPtr<USkyAtmosphereComponent> Atmosphere;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Earth Catastrophe")
	TObjectPtr<USkyLightComponent> SkyLight;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Earth Catastrophe")
	TObjectPtr<UExponentialHeightFogComponent> Fog;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Earth Catastrophe")
	TObjectPtr<UVolumetricCloudComponent> Clouds;
};
