// Structs mirroring the bridge protocol (docs/BRIDGE_PROTOCOL.md, sim/bridge/protocol.js).
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
#pragma once

#include "CoreMinimal.h"
#include "ECBridgeTypes.generated.h"

/** Provenance of the data. Label must stay on screen while anything made from the data is visible. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECSource
{
	GENERATED_BODY()

	/** simulated, documented or test (shared with the political simulator's bridge). */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Source")
	FString Status;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Source")
	FString Label;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Source")
	FString Note;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Source")
	FString Scenario;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Source")
	FString Seed;
};

/** Simulation clock: one tick = one simulated hour, UTC. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECTime
{
	GENERATED_BODY()

	/** Hours since the start of the run. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Time")
	int32 Tick = 0;

	/** Day number as the political simulator counts it (1970-01-01 = 0). */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Time")
	int32 Day = 0;

	/** Days since the start of the run (fractional). */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Time")
	double ElapsedDays = 0.0;

	/** Simulated date and time, ISO 8601, UTC. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Time")
	FString DateIso;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Time")
	int32 Year = 0;

	/** Hour of day, UTC, 0..23. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Time")
	int32 Hour = 0;

	/** Day of year, 0-based, fractional. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Time")
	double DayOfYear = 0.0;

	/** Latitude of the sub-solar point (where the Sun is in the zenith), degrees. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Time")
	double SunLatitude = 0.0;

	/** Longitude of the sub-solar point, degrees. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Time")
	double SunLongitude = 0.0;
};

/** Accumulated consequences of one event. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECImpact
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	double Deaths = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	double Injured = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	double Displaced = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	double LossUsd = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	double Affected = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	int32 Cities = 0;
};

/** A place the hazard is expected to reach. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECThreat
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	int32 City = -1;

	/** Tick at which the hazard is expected there. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	int32 EtaTick = 0;

	/** Expected severity at that city, 0..1. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	float Level = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	FName Hazard;
};

/** One simulation event (earthquake, cyclone, flood, epidemic ...). */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECEvent
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	int32 Id = -1;

	/** Catalogue type: earthquake, tropical_cyclone, flood, wildfire ... */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	FName Type;

	/** geological, atmospheric, cosmic, infrastructure, epidemic, societal. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	FName Category;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	FString Name;

	/** Reference point (epicentre, storm centre ...), degrees. It may move. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	double Latitude = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	double Longitude = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	int32 Country = -1;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	int32 StartTick = 0;

	/** -1 while the event is active. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	int32 EndTick = -1;

	/** forecast, onset, peak, decay, recovery, ended. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	FName Phase;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	int32 PhaseTick = 0;

	/** 0..1, comparable across event types. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	float Severity = 0.f;

	/** Current footprint radius, km (0 if not meaningful). */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	float RadiusKm = 0.f;

	/** Numeric catalogue parameters (magnitude, maxWindMs, depthM ...); booleans arrive as 0 / 1. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	TMap<FName, double> NumberParams;

	/** Text catalogue parameters (faultType, kind, volcanoName ...). */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	TMap<FName, FString> TextParams;

	/** Event that caused this one, -1 for a root event. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	int32 CauseId = -1;

	/** First ancestor of the causal chain. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	int32 RootId = -1;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	FECImpact Impact;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	TArray<FECThreat> Threats;

	/** Track of a moving event as (X = latitude, Y = longitude) points; empty if it has none. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Event")
	TArray<FVector2D> Track;

	bool IsActive() const { return EndTick < 0; }
};

/** Dynamic state of one city. Cities the server never mentioned are pristine. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECCityState
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	int32 Id = -1;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	double Population = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	double Deaths = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	double Injured = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	double Displaced = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	double Evacuated = 0.0;

	/** Public warning level: 0 none, 1 advisory, 2 warning, 3 evacuation order. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	int32 Alert = 0;

	/** Building stock damage ratio, 0..1. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	float Damage = 0.f;

	/** Service levels, 0..1 (1 = normal). */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	float Power = 1.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	float Comms = 1.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	float Water = 1.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	float Transport = 1.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	float Health = 1.f;

	/** Id of the event that last damaged the city, -1 if none. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	int32 LastEvent = -1;

	/** Every other column the server sent (powerInt, waterInt ...). */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	TMap<FName, double> Extra;
};

/** Static description of a city (from the `world` message or a scene descriptor). */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECCityInfo
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	int32 Id = -1;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	FString Name;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	FString NameHu;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	int32 Country = -1;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	double Latitude = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	double Longitude = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	double Population = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	bool bCapital = false;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	bool bCoastal = false;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|City")
	float ElevationM = 0.f;
};

/** A notable moment: phase change, event log entry (landfall, crest ...), applied command, module signal. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECSignal
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Signal")
	int32 Tick = 0;

	/** event:phase, event:log, command:applied, or a module signal such as grid:cascade. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Signal")
	FName Name;

	/** Event the signal belongs to, -1 if none. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Signal")
	int32 EventId = -1;

	/** The complete signal record as JSON text, for anything not covered above. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Signal")
	FString Json;
};

/** What an event looks like from one place right now (sim/bridge/effects.js). */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECEffects
{
	GENERATED_BODY()

	/** earthquake, tsunami, flood, cyclone, volcano, wildfire ... */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FName Kind;

	/** severity x phase weight, 0..1. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float Intensity = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float PhaseWeight = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double AgeTicks = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double DistKm = 0.0;

	/** Compass direction from the place to the event. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double BearingDeg = 0.0;

	/** Physical parameters of the effect: mmi, pgaG, plumeKm, localWindMs, waterM ... */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	TMap<FName, double> Values;

	double Get(const TCHAR* Name, double Default = 0.0) const
	{
		const double* Found = Values.Find(FName(Name));
		return Found ? *Found : Default;
	}
};

/** An event as it is felt in a local scene. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECSceneEvent
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FECEvent Event;

	/** Position relative to the scene origin. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double EastKm = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double NorthKm = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FECEffects Effects;
};

/** A city of a local scene. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECSceneCity
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FECCityInfo Info;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FECCityState State;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double EastKm = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double NorthKm = 0.0;

	/** Shared field values at the city. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float FloodM = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float Fire = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float Smoke = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float AshMm = 0.f;
};

/** A ready-made camera position (sim/bridge/cameras.js). Position and target are X = km east, Y = km north, Z = metres above sea level. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECCameraRig
{
	GENERATED_BODY()

	/** satellite, aerial, street, radar, news, free. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FName Mode;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FVector Position = FVector::ZeroVector;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FVector LookAt = FVector::ZeroVector;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float FocalLengthMm = 35.f;

	/** push_in, orbit, walk, static, slow_orbit, free. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FName Move;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float OrbitRadiusKm = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	bool bOrthographic = false;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float OrthoWidthKm = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	bool bSnapToGround = false;
};

/** n x n terrain samples around the scene origin; row 0 = north edge, column 0 = west edge. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECTerrainPatch
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	int32 N = 0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double SizeKm = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	TArray<float> ElevationM;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	TArray<float> Land;

	/** Height difference between the mean and the highest ground of the source cell: scale for procedural detail. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float ReliefM = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float Ruggedness = 0.f;
};

/** One place at one moment: what the scene director draws. */
USTRUCT(BlueprintType)
struct ECBRIDGE_API FECSceneState
{
	GENERATED_BODY()

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FECSource Source;

	/** Permanent label, both languages. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FString Disclaimer;

	/** Simulated hours since the start of the run; fractional while playing a scene file. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double Tick = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FString DateIso;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double OriginLat = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double OriginLon = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double RadiusKm = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FString PlaceName;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double SeaLevelM = 0.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double SunElevationDeg = 45.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	double SunAzimuthDeg = 180.0;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float TempC = 15.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float PrecipMmDay = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float SnowCm = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float WindMs = 0.f;

	/** Direction the wind blows from. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float WindFromDeg = 0.f;

	/** Rendering hint that follows from the rain rate; not a simulated value. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float CloudCover = 0.15f;

	/** Share of normal sunlight reaching the ground. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float Sunlight = 1.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float Smoke = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float AshAir = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float AshMm = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	float Aurora = 0.f;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	TArray<FECSceneCity> Cities;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	TArray<FECSceneEvent> Events;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	int32 FocusEventId = -1;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	TArray<FECCameraRig> Cameras;

	/** Static terrain reference; the patch is loaded again only when it changes. */
	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FString TerrainRef;

	UPROPERTY(BlueprintReadOnly, Category = "Earth Catastrophe|Scene")
	FString TerrainPath;

	const FECSceneEvent* Focus() const
	{
		return Events.FindByPredicate([this](const FECSceneEvent& E) { return E.Event.Id == FocusEventId; });
	}
};
