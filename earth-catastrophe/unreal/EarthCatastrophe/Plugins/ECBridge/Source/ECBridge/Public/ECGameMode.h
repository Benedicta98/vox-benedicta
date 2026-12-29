// Interactive viewer: keys 1-6 = satellite, aerial, street, radar, news, free camera;
// Space = pause / resume; in live mode N = one simulated hour.
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/PlayerController.h"
#include "ECGameMode.generated.h"

class AECSceneDirector;
class UECBroadcastOverlay;

UCLASS()
class ECBRIDGE_API AECPlayerController : public APlayerController
{
	GENERATED_BODY()

public:
	virtual void SetupInputComponent() override;
	virtual void PlayerTick(float DeltaTime) override;

protected:
	virtual void BeginPlay() override;

private:
	void SelectMode(int32 Index);
	void Mode1();
	void Mode2();
	void Mode3();
	void Mode4();
	void Mode5();
	void Mode6();
	void TogglePause();
	void StepHour();

	UPROPERTY(Transient)
	TObjectPtr<AECSceneDirector> Director;

	UPROPERTY(Transient)
	TObjectPtr<UECBroadcastOverlay> Overlay;

	bool bPaused = false;
};

UCLASS()
class ECBRIDGE_API AECGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AECGameMode();
};
