// Puts one place of the simulated world on screen: feeds sky, terrain, effects, cameras and overlay.
//   SceneFile  - plays an exported scene. PlaybackSeconds decides everything, so Sequencer needs a
//                single float track and every render of the same second is the same picture.
//   LiveBridge - follows the strongest event of a running simulation.
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ECBridgeTypes.h"
#include "ECSceneDirector.generated.h"

class AECCameraRig;
class AECEffectController;
class AECSunSky;
class AECTerrain;
class FECSceneFile;
class UECBridgeSubsystem;

UENUM(BlueprintType)
enum class EECSceneSource : uint8
{
	SceneFile,
	LiveBridge
};

/** Playback second -> simulated tick; the time plan is piecewise linear. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECTimeKey
{
	GENERATED_BODY()

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe")
	double Second = 0.0;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe")
	double Tick = 0.0;
};

UCLASS()
class ECBRIDGE_API AECSceneDirector : public AActor
{
	GENERATED_BODY()

public:
	AECSceneDirector();

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe")
	EECSceneSource Source = EECSceneSource::SceneFile;

	/** Scene file; relative paths start at the project directory, for example Scenes/pinatubo.json. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe")
	FString SceneFile;

	/** Empty: the whole scene at 0.75 s per simulated hour. ec_build_cinematic.py fills it. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe")
	TArray<FECTimeKey> TimePlan;

	/** Playback clock; animate this in Sequencer. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Interp, Category = "Earth Catastrophe")
	float PlaybackSeconds = 0.f;

	/** Lets PlaybackSeconds run by itself in game. Off when Sequencer drives it. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe")
	bool bAutoPlay = false;

	/** Setter that Sequencer uses for PlaybackSeconds. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void SetPlaybackSeconds(float Value);

	/** Reads SceneFile and builds the set. */
	UFUNCTION(BlueprintCallable, CallInEditor, Category = "Earth Catastrophe")
	bool LoadScene();

	/** Shows one of the six camera modes in the game view. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void SetCameraMode(FName Mode);

	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	const FECSceneState& GetScene() const { return Scene; }

	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	FName GetCameraMode() const { return CameraMode; }

	virtual void Tick(float DeltaSeconds) override;
	virtual bool ShouldTickIfViewportsOnly() const override { return true; }

protected:
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void Destroyed() override;

private:
	UFUNCTION()
	void HandleScene(const FECSceneState& InScene);
	UFUNCTION()
	void HandleTerrain(const FECTerrainPatch& Patch);
	UFUNCTION()
	void HandleTime(const FECTime& Time);

	double TickAt(double Second) const;
	/** Finds or spawns sky and terrain. */
	void PrepareStage();
	/** Draws the current Scene at a playback second. */
	void Show(double Seconds);
	void ClearEffects();
	void PlaceGameCamera(double Seconds);
	/** The six presets for a scene file, which only stores the shots of its film. */
	TArray<FECCameraRig> PresetRigs() const;
	UECBridgeSubsystem* Bridge() const;

	UPROPERTY(Transient)
	TObjectPtr<AECSunSky> Sky;

	UPROPERTY(Transient)
	TObjectPtr<AECTerrain> Terrain;

	/** Camera of the game view; film cameras are separate actors. */
	UPROPERTY(Transient)
	TObjectPtr<AECCameraRig> GameCamera;

	UPROPERTY(Transient)
	TMap<int32, TObjectPtr<AECEffectController>> Effects;

	TSharedPtr<FECSceneFile> File;
	FString LoadedFile;
	FECSceneState Scene;
	FName CameraMode = TEXT("aerial");
	/** Live mode: when each event was first seen in its first simulated hour (real seconds). */
	TMap<int32, double> FirstSeen;
	double LastRequest = -1.0;
	double LiveSeconds = 0.0;
	float ShownSeconds = -1.f;
	bool bWaitingForScene = false;
	bool bTerrainReady = false;
};
