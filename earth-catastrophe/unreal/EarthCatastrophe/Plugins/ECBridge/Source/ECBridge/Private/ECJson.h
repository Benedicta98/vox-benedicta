// Bridge JSON -> structs. Reads only the fields that are present, so the same functions apply
// complete records and the partial records of a delta.
#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "ECBridgeTypes.h"

namespace ECJson
{
	using FObj = TSharedPtr<FJsonObject>;

	FObj Parse(const FString& Text);
	FString ToText(const FObj& Object);

	void Get(const FObj& O, const TCHAR* Key, double& Out);
	void Get(const FObj& O, const TCHAR* Key, float& Out);
	void Get(const FObj& O, const TCHAR* Key, int32& Out);
	void Get(const FObj& O, const TCHAR* Key, bool& Out);
	void Get(const FObj& O, const TCHAR* Key, FString& Out);
	void Get(const FObj& O, const TCHAR* Key, FName& Out);
	void Get(const FObj& O, const TCHAR* Key, TArray<double>& Out);
	void Get(const FObj& O, const TCHAR* Key, TArray<float>& Out);
	/** Nested object, or null. */
	FObj Child(const FObj& O, const TCHAR* Key);
	/** Array of objects; empty if missing. */
	TArray<FObj> Children(const FObj& O, const TCHAR* Key);

	void ReadSource(const FObj& Message, FECSource& Out);
	/** "Fiktív szimuláció / Fictional simulation"; never empty. */
	FString ReadDisclaimer(const FObj& Message);
	void ReadTime(const FObj& O, FECTime& Out);
	void ReadEvent(const FObj& O, FECEvent& Out);
	void ReadCityState(const FObj& O, FECCityState& Out);
	void ReadCityInfo(const FObj& O, FECCityInfo& Out);
	void ReadEffects(const FObj& O, FECEffects& Out);
	void ReadTerrain(const FObj& O, FECTerrainPatch& Out);
	/** Answer of GET /v1/scene. */
	void ReadLocalScene(const FObj& O, FECSceneState& Out);
	/** Quantised grid field -> values (row 0 = north). */
	bool DecodeField(const FObj& O, int32& W, int32& H, TArray<float>& Out);
}
