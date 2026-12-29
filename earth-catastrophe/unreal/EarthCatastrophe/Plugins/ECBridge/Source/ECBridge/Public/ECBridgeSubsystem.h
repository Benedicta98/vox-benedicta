// Connection to a running simulation (tools/bridge-server.js, docs/BRIDGE_PROTOCOL.md).
//
// Polls GET /v1/delta with its cursor and mirrors the simulation state: events, cities, clock.
// The server is authoritative - this class never changes state, it only issues commands.
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
#pragma once

#include "CoreMinimal.h"
#include "Containers/Ticker.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "ECBridgeTypes.h"
#include "ECBridgeSubsystem.generated.h"

class FJsonObject;

DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FECConnectionDelegate, bool, bConnected, const FString&, Message);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FECEventDelegate, const FECEvent&, Event);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_TwoParams(FECPhaseDelegate, const FECEvent&, Event, FName, OldPhase);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FECCityDelegate, const FECCityState&, City);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FECTimeDelegate, const FECTime&, Time);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FECSignalDelegate, const FECSignal&, Signal);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FECSceneDelegate, const FECSceneState&, Scene);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(FECTerrainDelegate, const FECTerrainPatch&, Terrain);
DECLARE_DYNAMIC_MULTICAST_DELEGATE_ThreeParams(FECLayerDelegate, int32, Width, int32, Height, const TArray<float>&, Values);

UCLASS(Config = Game, DefaultConfig)
class ECBRIDGE_API UECBridgeSubsystem : public UGameInstanceSubsystem
{
	GENERATED_BODY()

public:
	/** Address of the bridge. The server only listens on this machine. */
	UPROPERTY(Config, EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe")
	FString ServerUrl = TEXT("http://127.0.0.1:8792");

	/** Seconds between polls. */
	UPROPERTY(Config, EditAnywhere, BlueprintReadWrite, Category = "Earth Catastrophe")
	float PollInterval = 0.1f;

	virtual void Deinitialize() override;

	// ---- connection

	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void Connect();

	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void Disconnect();

	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	bool IsConnected() const { return bConnected; }

	// ---- mirrored state

	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	FECSource GetSource() const { return Source; }

	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	FECTime GetTime() const { return Time; }

	/** Active events, oldest first. */
	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	TArray<FECEvent> GetEvents() const;

	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	bool FindEvent(int32 EventId, FECEvent& Event) const;

	/** False when the server never reported the city: it is untouched. */
	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	bool FindCityState(int32 CityId, FECCityState& City) const;

	/** Static city list; filled by RequestWorld. */
	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	const TArray<FECCityInfo>& GetCityInfos() const { return CityInfos; }

	UFUNCTION(BlueprintPure, Category = "Earth Catastrophe")
	float GetGlobal(FName Name, float Default = 0.f) const;

	// ---- control

	/** Starts a new game on the server. Empty scenario = free world. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe|Control")
	void NewSession(const FString& Seed, const FString& Scenario);

	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe|Control")
	void StepHours(int32 Hours);

	/** Simulated hours per real second; 0 pauses. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe|Control")
	void SetSpeed(float HoursPerSecond);

	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe|Control")
	void Pause();

	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe|Control")
	void Resume();

	/** Queues a simulation command, for example "spawn" or "crisis:evacuate". PayloadJson is a JSON object. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe|Control")
	void SendCommand(const FString& Type, const FString& PayloadJson);

	// ---- scenes

	/** Local scene around an event. Tick >= 0 asks for a past moment (replay). Answer: OnScene. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe|Scene")
	void RequestEventScene(int32 EventId, float RadiusKm = 0.f, int32 Tick = -1);

	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe|Scene")
	void RequestPlaceScene(double Latitude, double Longitude, float RadiusKm = 60.f, int32 Tick = -1);

	/** Terrain patch of a scene (FECSceneState::TerrainPath). Answer: OnTerrain. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe|Scene")
	void RequestTerrain(const FString& Path);

	/** City list and the global elevation grid. Answer: OnElevation. */
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe|Scene")
	void RequestWorld();

	// ---- notifications

	UPROPERTY(BlueprintAssignable, Category = "Earth Catastrophe")
	FECConnectionDelegate OnConnectionChanged;

	UPROPERTY(BlueprintAssignable, Category = "Earth Catastrophe")
	FECEventDelegate OnEventStarted;

	UPROPERTY(BlueprintAssignable, Category = "Earth Catastrophe")
	FECEventDelegate OnEventUpdated;

	UPROPERTY(BlueprintAssignable, Category = "Earth Catastrophe")
	FECPhaseDelegate OnEventPhaseChanged;

	UPROPERTY(BlueprintAssignable, Category = "Earth Catastrophe")
	FECEventDelegate OnEventEnded;

	UPROPERTY(BlueprintAssignable, Category = "Earth Catastrophe")
	FECCityDelegate OnCityStateChanged;

	UPROPERTY(BlueprintAssignable, Category = "Earth Catastrophe")
	FECTimeDelegate OnTimeChanged;

	UPROPERTY(BlueprintAssignable, Category = "Earth Catastrophe")
	FECSignalDelegate OnSignal;

	UPROPERTY(BlueprintAssignable, Category = "Earth Catastrophe")
	FECSceneDelegate OnScene;

	UPROPERTY(BlueprintAssignable, Category = "Earth Catastrophe")
	FECTerrainDelegate OnTerrain;

	UPROPERTY(BlueprintAssignable, Category = "Earth Catastrophe")
	FECLayerDelegate OnElevation;

private:
	using FReply = TFunction<void(const TSharedPtr<FJsonObject>&)>;

	/** Sends a request; Done runs on the game thread, with null when it failed. */
	void Send(const FString& Verb, const FString& Path, const FString& Body, FReply Done);
	void Post(const FString& Path, const FString& Body);
	bool Tick(float DeltaSeconds);
	void Poll();
	void SetConnected(bool bNow, const FString& Message);
	void ApplySnapshot(const TSharedPtr<FJsonObject>& Message);
	void ApplyDelta(const TSharedPtr<FJsonObject>& Message);
	void ApplyCity(const TSharedPtr<FJsonObject>& Row);

	FTSTicker::FDelegateHandle Ticker;
	FString Cursor;
	/** Answers to requests of an earlier connection are ignored. */
	int32 Generation = 0;
	double NextPoll = 0.0;
	bool bWanted = false;
	bool bConnected = false;
	bool bPolling = false;

	FECSource Source;
	FECTime Time;
	TMap<int32, FECEvent> Events;
	TMap<int32, FECCityState> Cities;
	TArray<FECCityInfo> CityInfos;
	TMap<FName, double> Globals;
};
