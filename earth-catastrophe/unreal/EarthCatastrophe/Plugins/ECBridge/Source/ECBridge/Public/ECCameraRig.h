// Camera with the permanent fictional-simulation label in front of its lens. The label is geometry,
// so it is part of every viewport, Sequencer and Movie Render Queue picture taken with the rig.
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
#pragma once

#include "CoreMinimal.h"
#include "CineCameraActor.h"
#include "ECBridgeTypes.h"
#include "ECCameraRig.generated.h"

class AECTerrain;
class UTextRenderComponent;

UCLASS()
class ECBRIDGE_API AECCameraRig : public ACineCameraActor
{
	GENERATED_BODY()

public:
	AECCameraRig(const FObjectInitializer& ObjectInitializer);

	/** satellite, aerial, street, radar, news or free. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe")
	FName Mode = TEXT("aerial");

	/** Moves the camera to a preset; Seconds drives orbits and pushes. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void ApplyRig(const FECCameraRig& Rig, const AECTerrain* Terrain, double Seconds);

	/** Text in front of the lens. The fictional-simulation label is always part of it. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void SetLabel(const FString& Disclaimer, const FString& Details);

	/** Ground motion in cm, added to the camera position. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void SetShake(const FVector& Offset);

	/** Keeps the label at the same place and size in the picture for the current lens. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void FitLabel();

	virtual void OnConstruction(const FTransform& Transform) override;

private:
	UPROPERTY(VisibleAnywhere, Category = "Earth Catastrophe")
	TObjectPtr<UTextRenderComponent> Label;
};
