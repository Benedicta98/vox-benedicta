// Ground, sea and cities of a scene, built procedurally from the terrain patch and city states.
// Large-scale relief is simulated-world data; small-scale relief and building layout are invented detail.
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "ECBridgeTypes.h"
#include "ECTerrain.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInstanceDynamic;
class UProceduralMeshComponent;
class UStaticMeshComponent;

UCLASS()
class ECBRIDGE_API AECTerrain : public AActor
{
	GENERATED_BODY()

public:
	AECTerrain();

	/** Vertices along one side of the ground mesh. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe", meta = (ClampMin = "33", ClampMax = "513"))
	int32 Resolution = 257;

	/** Buildings drawn for the largest city of the scene. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe", meta = (ClampMin = "0", ClampMax = "20000"))
	int32 MaxBuildings = 4000;

	/** Rebuilds ground and cities. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void Build(const FECTerrainPatch& InPatch, const FECSceneState& Scene);

	/** Sea level, ash, snow and city states of the moment. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void ApplyScene(const FECSceneState& Scene);

	/** Ground height in metres above the reference sea level. */
	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	double HeightM(double EastKm, double NorthKm) const;

	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	double HalfSizeKm() const { return Patch.SizeKm * 0.5; }

private:
	struct FBuilding
	{
		int32 City = 0;
		double EastKm = 0.0, NorthKm = 0.0, GroundM = 0.0, WidthM = 20.0, HeightM = 10.0, Yaw = 0.0;
		/** Falls when the damage share of its city passes this number, 0..1. */
		double Fragility = 1.0;
		/** Dark when the share of the city with power is below this number, 0..1. */
		double PowerRank = 0.0;
	};

	void BuildCities(const FECSceneState& Scene);
	void PlaceBuildings(const FECSceneState& Scene);
	double PatchHeight(double EastKm, double NorthKm) const;

	UPROPERTY(VisibleAnywhere, Category = "Earth Catastrophe")
	TObjectPtr<UProceduralMeshComponent> Ground;

	UPROPERTY(VisibleAnywhere, Category = "Earth Catastrophe")
	TObjectPtr<UStaticMeshComponent> Sea;

	UPROPERTY(VisibleAnywhere, Category = "Earth Catastrophe")
	TObjectPtr<UInstancedStaticMeshComponent> Buildings;

	/** The same buildings with their windows lit: shown for the share of the city that has power. */
	UPROPERTY(VisibleAnywhere, Category = "Earth Catastrophe")
	TObjectPtr<UInstancedStaticMeshComponent> LitBuildings;

	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> GroundMaterial;

	UPROPERTY(Transient)
	TObjectPtr<UMaterialInstanceDynamic> LitMaterial;

	FECTerrainPatch Patch;
	TArray<FBuilding> Plan;
	/** City centres (east, north, radius km): invented relief is flattened there. */
	TArray<FVector> Towns;
	/** Damage / power / night state the instances were last built for. */
	TArray<float> Shown;
};
