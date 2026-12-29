// A keyframed scene file (tools/cli.js export-scene, GET /v1/cinematic): samples the recorded
// simulation at any moment. Same file, same tick -> same picture.
#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "ECBridgeTypes.h"

class FECSceneFile
{
public:
	/** Reads the file; on failure Error says why. */
	bool Load(const FString& Path, FString& Error);
	bool IsLoaded() const { return Ticks.Num() > 0; }

	/** State at a fractional tick. Continuous quantities are interpolated, states and phases held. */
	void Sample(double Tick, FECSceneState& Out) const;

	const FECTerrainPatch& Terrain() const { return Patch; }
	double FromTick() const { return Ticks[0]; }
	double ToTick() const { return Ticks.Last(); }

private:
	using FTrack = TArray<double>;
	using FTracks = TMap<FName, FTrack>;

	struct FRelated
	{
		FECEvent Event;
		TArray<double> Frames, East, North, Radius, Severity;
		TArray<FName> Phases;
	};

	/** Frame at or before the tick and the position between it and the next one. */
	void Locate(double Tick, int32& Frame, double& Alpha) const;
	static double Value(const FTrack* Track, int32 Frame, double Alpha, double Default);
	static FTracks ReadTracks(const TSharedPtr<FJsonObject>& O);

	FECSceneState Base;
	FECTerrainPatch Patch;
	FTrack Ticks;
	FTracks Sun, Event, EventParams, Impact, Effects, Wind, Globals;
	/** Field name -> value at the scene centre. */
	FTracks Fields;
	FTrack EffectIntensity;
	TArray<FName> Phases;
	TArray<FTracks> CityTracks;
	TArray<FRelated> Related;
	FName EffectKind;
	double StartEpochSeconds = 0.0;
};
