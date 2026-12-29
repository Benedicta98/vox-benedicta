// The whole planet from the simulation's own grid: relief, sun, active events. Live bridge only.
// Place it alone in an empty level (ec_build_cinematic.build_globe_level() does).
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ECBridgeTypes.h"
#include "ECGlobe.generated.h"

class UDirectionalLightComponent;
class UInstancedStaticMeshComponent;
class UProceduralMeshComponent;
class UTextRenderComponent;

UCLASS()
class ECBRIDGE_API AECGlobe : public AActor
{
	GENERATED_BODY()

public:
	AECGlobe();

	/** Radius of the model in cm. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe")
	float Radius = 1000.f;

	/** Height exaggeration; 1 = true to scale (invisible). */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe")
	float Relief = 12.f;

protected:
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;

private:
	UFUNCTION()
	void HandleElevation(int32 Width, int32 Height, const TArray<float>& Values);
	UFUNCTION()
	void HandleTime(const FECTime& Time);
	UFUNCTION()
	void HandleConnection(bool bConnected, const FString& Message);

	UPROPERTY(VisibleAnywhere, Category = "Earth Catastrophe")
	TObjectPtr<UProceduralMeshComponent> Surface;

	UPROPERTY(VisibleAnywhere, Category = "Earth Catastrophe")
	TObjectPtr<UInstancedStaticMeshComponent> Markers;

	UPROPERTY(VisibleAnywhere, Category = "Earth Catastrophe")
	TObjectPtr<UDirectionalLightComponent> Sun;

	UPROPERTY(VisibleAnywhere, Category = "Earth Catastrophe")
	TObjectPtr<UTextRenderComponent> Label;
};
