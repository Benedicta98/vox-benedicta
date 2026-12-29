// Visuals of one event. A controller is a pure function of the scene state and the playback clock:
// the same moment always looks the same, whatever was shown before (needed for offline rendering).
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ECBridgeTypes.h"
#include "ECEffectController.generated.h"

class AECTerrain;
class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UPointLightComponent;
class UStaticMeshComponent;

/** Clocks of a frame. */
struct FECFrame
{
	const FECSceneState& Scene;
	const FECSceneEvent& Event;
	const AECTerrain& Terrain;
	/** Playback seconds: drives motion that has no simulated counterpart (billowing, flicker). */
	double Seconds = 0.0;
	/** Real seconds since the event began, for effects that are over in minutes. */
	double SinceStart = 0.0;
};

UCLASS(Abstract)
class ECBRIDGE_API AECEffectController : public AActor
{
	GENERATED_BODY()

public:
	AECEffectController();

	/** Controller class for an effect kind; null when the kind has no visuals of its own. */
	static TSubclassOf<AECEffectController> ClassFor(FName Kind);

	virtual void Show(const FECFrame& Frame) {}

	/** Displacement of the ground in cm, for cameras. */
	virtual FVector GroundMotion(const FECFrame& Frame) const { return FVector::ZeroVector; }

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe")
	int32 EventId = -1;

protected:
	UInstancedStaticMeshComponent* MakeInstances(const TCHAR* Name);
	/** Assigns mesh and material on first use (assets are not loaded in constructors). */
	UMaterialInstanceDynamic* Dress(UInstancedStaticMeshComponent* Component, const TCHAR* Shape, const TCHAR* MaterialName);
	static void Place(UInstancedStaticMeshComponent* Component, const TArray<FTransform>& Transforms);
	/** Uneven ball of smoke or cloud; Size in metres. */
	static FTransform Puff(const FVector& Location, double SizeM, int32 Seed, double Flatten = 1.0);
};

/** Shaking of the ground. Building damage itself comes from the city state (AECTerrain). */
UCLASS()
class ECBRIDGE_API AECEarthquakeController : public AECEffectController
{
	GENERATED_BODY()

public:
	AECEarthquakeController();
	virtual void Show(const FECFrame& Frame) override;
	virtual FVector GroundMotion(const FECFrame& Frame) const override;

private:
	/** Dust over the damaged part of the cities. */
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Dust;
};

/** River flood, storm surge or tsunami: standing water at the simulated depth, plus the wave front. */
UCLASS()
class ECBRIDGE_API AECFloodController : public AECEffectController
{
	GENERATED_BODY()

public:
	AECFloodController();
	virtual void Show(const FECFrame& Frame) override;

private:
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Water;

	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Foam;
};

/** Spiral cloud bands around the eye. */
UCLASS()
class ECBRIDGE_API AECCycloneController : public AECEffectController
{
	GENERATED_BODY()

public:
	AECCycloneController();
	virtual void Show(const FECFrame& Frame) override;

private:
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Bands;
};

/** Eruption column with umbrella cloud, glow at the vent. */
UCLASS()
class ECBRIDGE_API AECVolcanoController : public AECEffectController
{
	GENERATED_BODY()

public:
	AECVolcanoController();
	virtual void Show(const FECFrame& Frame) override;

private:
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Plume;

	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Lava;

	UPROPERTY()
	TObjectPtr<UPointLightComponent> Glow;
};

/** Fire front along the perimeter, burned ground behind it, smoke downwind. */
UCLASS()
class ECBRIDGE_API AECWildfireController : public AECEffectController
{
	GENERATED_BODY()

public:
	AECWildfireController();
	virtual void Show(const FECFrame& Frame) override;

private:
	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Flames;

	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Smoke;

	UPROPERTY()
	TObjectPtr<UInstancedStaticMeshComponent> Scar;

	UPROPERTY()
	TObjectPtr<UPointLightComponent> Glow;
};
