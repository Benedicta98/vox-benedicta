#include "ECGeo.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "UObject/UObjectGlobals.h"

FVector UECGeo::LocalToWorld(double EastKm, double NorthKm, double UpM)
{
	return FVector(NorthKm * 100000.0, EastKm * 100000.0, UpM * 100.0);
}

FVector UECGeo::GlobePosition(double LatDeg, double LonDeg, double Radius)
{
	const double Lat = FMath::DegreesToRadians(LatDeg), Lon = FMath::DegreesToRadians(LonDeg);
	return FVector(FMath::Cos(Lat) * FMath::Cos(Lon), -FMath::Cos(Lat) * FMath::Sin(Lon), FMath::Sin(Lat)) * Radius;
}

FRotator UECGeo::SunLightRotation(double ElevationDeg, double AzimuthDeg)
{
	return FRotator(-ElevationDeg, AzimuthDeg + 180.0, 0.0);
}

FVector UECGeo::Bearing(double Deg)
{
	const double A = FMath::DegreesToRadians(Deg);
	return FVector(FMath::Cos(A), FMath::Sin(A), 0.0);
}

UMaterialInterface* UECGeo::Material(const TCHAR* Name)
{
	const FString Path = FString::Printf(TEXT("/Game/EarthCatastrophe/Materials/%s.%s"), Name, Name);
	if (UMaterialInterface* Found = LoadObject<UMaterialInterface>(nullptr, *Path, nullptr, LOAD_NoWarn | LOAD_Quiet)) { return Found; }
	return LoadObject<UMaterialInterface>(nullptr, TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
}

UStaticMesh* UECGeo::BasicShape(const TCHAR* Name)
{
	return LoadObject<UStaticMesh>(nullptr, *FString::Printf(TEXT("/Engine/BasicShapes/%s.%s"), Name, Name));
}

double UECGeo::Hash(int32 I, int32 K)
{
	uint32 H = static_cast<uint32>(I) * 374761393u + static_cast<uint32>(K) * 668265263u + 1274126177u;
	H = (H ^ (H >> 13)) * 1274126177u;
	H ^= H >> 16;
	return static_cast<double>(H & 0xFFFFFFu) / 16777216.0;
}
