// Coordinates of the renderer. Local scenes: X = north, Y = east, Z = up, 1 unit = 1 cm, so a
// compass bearing is a yaw angle. Globe: Z = north pole, +X = 0 deg longitude, east = -Y at +X.
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintFunctionLibrary.h"
#include "ECBridgeTypes.h"
#include "ECGeo.generated.h"

class UMaterialInterface;
class UStaticMesh;

UCLASS()
class ECBRIDGE_API UECGeo : public UBlueprintFunctionLibrary
{
	GENERATED_BODY()

public:
	/** Kilometres east / north of the scene origin and metres above sea level -> world position. */
	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe|Geo")
	static FVector LocalToWorld(double EastKm, double NorthKm, double UpM);

	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe|Geo")
	static FVector GlobePosition(double LatDeg, double LonDeg, double Radius);

	/** Rotation of a directional light for a sun at this height above the horizon and compass bearing. */
	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe|Geo")
	static FRotator SunLightRotation(double ElevationDeg, double AzimuthDeg);

	/** Unit vector towards a compass bearing. */
	static FVector Bearing(double Deg);

	/** Material made by Content/Python/ec_materials.py, or the engine's basic shape material until it exists. */
	static UMaterialInterface* Material(const TCHAR* Name);
	/** /Engine/BasicShapes/<Name>: Cube, Sphere, Cylinder, Cone, Plane (100 cm across). */
	static UStaticMesh* BasicShape(const TCHAR* Name);
	/** Deterministic pseudo-random number 0..1 for item i, channel k. */
	static double Hash(int32 I, int32 K);
};
