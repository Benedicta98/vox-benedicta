#include "ECGameMode.h"
#include "Blueprint/UserWidget.h"
#include "Components/InputComponent.h"
#include "ECBridgeSubsystem.h"
#include "ECBroadcastOverlay.h"
#include "ECSceneDirector.h"
#include "Engine/GameInstance.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/DefaultPawn.h"
#include "InputCoreTypes.h"

AECGameMode::AECGameMode()
{
	PlayerControllerClass = AECPlayerController::StaticClass();
	DefaultPawnClass = ADefaultPawn::StaticClass();
}

void AECPlayerController::BeginPlay()
{
	Super::BeginPlay();
	for (TActorIterator<AECSceneDirector> It(GetWorld()); It; ++It) { Director = *It; break; }
	if (!Director || !IsLocalController()) { return; } // e.g. the globe level, which carries its own label
	Overlay = CreateWidget<UECBroadcastOverlay>(this, UECBroadcastOverlay::StaticClass());
	if (Overlay) { Overlay->AddToViewport(100); }
	Director->SetCameraMode(TEXT("aerial"));
}

void AECPlayerController::SetupInputComponent()
{
	Super::SetupInputComponent();
	InputComponent->BindKey(EKeys::One, IE_Pressed, this, &AECPlayerController::Mode1);
	InputComponent->BindKey(EKeys::Two, IE_Pressed, this, &AECPlayerController::Mode2);
	InputComponent->BindKey(EKeys::Three, IE_Pressed, this, &AECPlayerController::Mode3);
	InputComponent->BindKey(EKeys::Four, IE_Pressed, this, &AECPlayerController::Mode4);
	InputComponent->BindKey(EKeys::Five, IE_Pressed, this, &AECPlayerController::Mode5);
	InputComponent->BindKey(EKeys::Six, IE_Pressed, this, &AECPlayerController::Mode6);
	InputComponent->BindKey(EKeys::SpaceBar, IE_Pressed, this, &AECPlayerController::TogglePause);
	InputComponent->BindKey(EKeys::N, IE_Pressed, this, &AECPlayerController::StepHour);
}

void AECPlayerController::PlayerTick(float DeltaTime)
{
	Super::PlayerTick(DeltaTime);
	if (Director && Overlay) { Overlay->ShowScene(Director->GetScene(), Director->GetCameraMode()); }
}

void AECPlayerController::SelectMode(int32 Index)
{
	static const TCHAR* const Modes[] = { TEXT("satellite"), TEXT("aerial"), TEXT("street"), TEXT("radar"), TEXT("news"), TEXT("free") };
	if (Director) { Director->SetCameraMode(FName(Modes[Index])); }
}

void AECPlayerController::Mode1() { SelectMode(0); }
void AECPlayerController::Mode2() { SelectMode(1); }
void AECPlayerController::Mode3() { SelectMode(2); }
void AECPlayerController::Mode4() { SelectMode(3); }
void AECPlayerController::Mode5() { SelectMode(4); }
void AECPlayerController::Mode6() { SelectMode(5); }

void AECPlayerController::TogglePause()
{
	bPaused = !bPaused;
	if (Director && Director->Source == EECSceneSource::SceneFile)
	{
		Director->bAutoPlay = !Director->bAutoPlay;
		return;
	}
	if (UECBridgeSubsystem* Link = GetGameInstance()->GetSubsystem<UECBridgeSubsystem>())
	{
		if (bPaused) { Link->Pause(); }
		else { Link->Resume(); }
	}
}

void AECPlayerController::StepHour()
{
	if (UECBridgeSubsystem* Link = GetGameInstance()->GetSubsystem<UECBridgeSubsystem>()) { Link->StepHours(1); }
}
