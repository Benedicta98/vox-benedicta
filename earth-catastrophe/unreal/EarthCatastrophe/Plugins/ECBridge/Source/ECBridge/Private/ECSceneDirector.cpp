#include "ECSceneDirector.h"
#include "ECBridgeLog.h"
#include "ECBridgeSubsystem.h"
#include "ECCameraRig.h"
#include "ECEffectController.h"
#include "ECSceneFile.h"
#include "ECSunSky.h"
#include "ECTerrain.h"
#include "Engine/GameInstance.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerController.h"
#include "Misc/Paths.h"

AECSceneDirector::AECSceneDirector()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

UECBridgeSubsystem* AECSceneDirector::Bridge() const
{
	const UGameInstance* Game = GetGameInstance();
	return Game ? Game->GetSubsystem<UECBridgeSubsystem>() : nullptr;
}

void AECSceneDirector::BeginPlay()
{
	Super::BeginPlay();
	if (Source == EECSceneSource::SceneFile)
	{
		LoadScene();
		return;
	}
	if (UECBridgeSubsystem* Link = Bridge())
	{
		Link->OnScene.AddDynamic(this, &AECSceneDirector::HandleScene);
		Link->OnTerrain.AddDynamic(this, &AECSceneDirector::HandleTerrain);
		Link->OnTimeChanged.AddDynamic(this, &AECSceneDirector::HandleTime);
		Link->Connect();
	}
}

void AECSceneDirector::EndPlay(const EEndPlayReason::Type Reason)
{
	if (UECBridgeSubsystem* Link = Bridge())
	{
		Link->OnScene.RemoveAll(this);
		Link->OnTerrain.RemoveAll(this);
		Link->OnTimeChanged.RemoveAll(this);
	}
	Super::EndPlay(Reason);
}

void AECSceneDirector::Destroyed()
{
	ClearEffects();
	Super::Destroyed();
}

void AECSceneDirector::ClearEffects()
{
	// All of them, including any the editor copied into a play session.
	if (UWorld* World = GetWorld())
	{
		for (TActorIterator<AECEffectController> It(World); It; ++It) { It->Destroy(); }
	}
	Effects.Reset();
}

template <typename T>
static T* FindOrSpawn(UWorld* World)
{
	for (TActorIterator<T> It(World); It; ++It) { return *It; }
	FActorSpawnParameters Params;
	Params.ObjectFlags |= RF_Transient; // rebuilt from the data, never saved
	return World->SpawnActor<T>(T::StaticClass(), FTransform::Identity, Params);
}

void AECSceneDirector::PrepareStage()
{
	UWorld* World = GetWorld();
	if (!World) { return; }
	if (!IsValid(Sky)) { Sky = FindOrSpawn<AECSunSky>(World); }
	if (!IsValid(Terrain)) { Terrain = FindOrSpawn<AECTerrain>(World); }
}

bool AECSceneDirector::LoadScene()
{
	const FString Path = FPaths::IsRelative(SceneFile) ? FPaths::ConvertRelativePathToFull(FPaths::ProjectDir(), SceneFile) : SceneFile;
	LoadedFile = SceneFile;
	const TSharedPtr<FECSceneFile> Loaded = MakeShared<FECSceneFile>();
	FString Error;
	if (!Loaded->Load(Path, Error))
	{
		UE_LOG(LogECBridge, Error, TEXT("%s"), *Error);
		File.Reset();
		return false;
	}
	File = Loaded;
	PrepareStage();
	if (!Terrain) { return false; }
	ClearEffects();
	File->Sample(TickAt(PlaybackSeconds), Scene);
	Terrain->Build(File->Terrain(), Scene);
	bTerrainReady = true;
	ShownSeconds = -1.f;
	SetPlaybackSeconds(PlaybackSeconds);
	return true;
}

double AECSceneDirector::TickAt(double Second) const
{
	if (TimePlan.Num() == 0) { return File ? File->FromTick() + FMath::Max(0.0, Second) / 0.75 : 0.0; }
	if (Second <= TimePlan[0].Second) { return TimePlan[0].Tick; }
	for (int32 I = 1; I < TimePlan.Num(); ++I)
	{
		const FECTimeKey &A = TimePlan[I - 1], &B = TimePlan[I];
		if (Second < B.Second) { return A.Tick + (B.Tick - A.Tick) * (Second - A.Second) / FMath::Max(1.0e-9, B.Second - A.Second); }
	}
	return TimePlan.Last().Tick;
}

void AECSceneDirector::SetPlaybackSeconds(float Value)
{
	PlaybackSeconds = Value;
	if (!File || !bTerrainReady || Source != EECSceneSource::SceneFile || ShownSeconds == Value) { return; }
	ShownSeconds = Value;
	File->Sample(TickAt(Value), Scene);
	Show(Value);
}

void AECSceneDirector::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	const bool bGame = GetWorld() && GetWorld()->IsGameWorld();
	if (Source == EECSceneSource::SceneFile)
	{
		// In the editor the scene appears as soon as the level is opened.
		if (!SceneFile.IsEmpty() && LoadedFile != SceneFile) { LoadScene(); }
		SetPlaybackSeconds(bGame && bAutoPlay ? PlaybackSeconds + DeltaSeconds : PlaybackSeconds);
		return;
	}
	if (bGame && bTerrainReady)
	{
		LiveSeconds += DeltaSeconds;
		Show(LiveSeconds);
	}
}

// ---------------------------------------------------------------- live mode

void AECSceneDirector::HandleTime(const FECTime& Time)
{
	UECBridgeSubsystem* Link = Bridge();
	const double Now = GetWorld()->GetRealTimeSeconds();
	if (!Link || (bWaitingForScene && Now - LastRequest < 5.0) || Now - LastRequest < 0.2) { return; }
	// Stay with the event on screen until it is over, then take the strongest one.
	FECEvent Focus;
	if (!Link->FindEvent(Scene.FocusEventId, Focus))
	{
		Focus.Severity = -1.f;
		for (const FECEvent& Event : Link->GetEvents())
		{
			if (Event.Severity > Focus.Severity && (Event.Latitude != 0.0 || Event.Longitude != 0.0)) { Focus = Event; }
		}
		if (Focus.Severity < 0.f) { return; }
	}
	bWaitingForScene = true;
	LastRequest = Now;
	Link->RequestEventScene(Focus.Id);
}

void AECSceneDirector::HandleScene(const FECSceneState& InScene)
{
	bWaitingForScene = false;
	const bool bNewPlace = InScene.TerrainRef != Scene.TerrainRef;
	Scene = InScene;
	PrepareStage();
	if (bNewPlace)
	{
		ClearEffects();
		bTerrainReady = false;
		if (UECBridgeSubsystem* Link = Bridge()) { Link->RequestTerrain(Scene.TerrainPath); }
	}
}

void AECSceneDirector::HandleTerrain(const FECTerrainPatch& Patch)
{
	if (!Terrain) { return; }
	Terrain->Build(Patch, Scene);
	bTerrainReady = true;
}

// ---------------------------------------------------------------- drawing

void AECSceneDirector::Show(double Seconds)
{
	UWorld* World = GetWorld();
	PrepareStage();
	if (!World || !Sky || !Terrain) { return; }
	Sky->ApplyScene(Scene);
	Terrain->ApplyScene(Scene);

	FVector Shake = FVector::ZeroVector;
	TSet<int32> Active;
	for (const FECSceneEvent& Event : Scene.Events)
	{
		const TSubclassOf<AECEffectController> Class = AECEffectController::ClassFor(Event.Effects.Kind);
		if (!Class || Event.Effects.AgeTicks < 0.0) { continue; }
		const int32 Id = Event.Event.Id;
		Active.Add(Id);
		TObjectPtr<AECEffectController>& Controller = Effects.FindOrAdd(Id);
		if (!IsValid(Controller))
		{
			FActorSpawnParameters Params;
			Params.ObjectFlags |= RF_Transient;
			Controller = World->SpawnActor<AECEffectController>(Class, FTransform::Identity, Params);
			if (!Controller) { continue; }
			Controller->EventId = Id;
		}
		double SinceStart = Event.Effects.AgeTicks * 3600.0;
		if (Source == EECSceneSource::LiveBridge)
		{
			// The live clock jumps by whole hours: play the first minutes in real time when the event appears.
			if (!FirstSeen.Contains(Id)) { FirstSeen.Add(Id, Event.Effects.AgeTicks <= 2.0 ? Seconds : -1.0e9); }
			SinceStart = Seconds - FirstSeen[Id];
		}
		const FECFrame Frame{ Scene, Event, *Terrain, Seconds, SinceStart };
		Controller->Show(Frame);
		Shake += Controller->GroundMotion(Frame);
	}
	for (auto It = Effects.CreateIterator(); It; ++It)
	{
		if (Active.Contains(It.Key())) { continue; }
		if (IsValid(It.Value())) { It.Value()->Destroy(); }
		It.RemoveCurrent();
	}

	if (World->IsGameWorld()) { PlaceGameCamera(Seconds); }
	const FString Details = Scene.Source.Label + TEXT("  ") + Scene.DateIso.Left(16).Replace(TEXT("T"), TEXT(" ")) + TEXT(" UTC");
	for (TActorIterator<AECCameraRig> It(World); It; ++It)
	{
		It->SetLabel(Scene.Disclaimer, Details);
		// Only cameras that stand on the ground are shaken; helicopters and satellites are not.
		It->SetShake(It->Mode == TEXT("street") ? Shake : FVector::ZeroVector);
	}
}

void AECSceneDirector::SetCameraMode(FName Mode)
{
	CameraMode = Mode;
	ShownSeconds = -1.f; // draw again even if the clock stands still
	APlayerController* Player = GetWorld() ? GetWorld()->GetFirstPlayerController() : nullptr;
	if (!Player) { return; }
	if (!IsValid(GameCamera))
	{
		FActorSpawnParameters Params;
		Params.ObjectFlags |= RF_Transient;
		GameCamera = GetWorld()->SpawnActor<AECCameraRig>(AECCameraRig::StaticClass(), FTransform::Identity, Params);
	}
	if (!GameCamera) { return; }
	if (Mode == TEXT("free"))
	{
		// Fly on from the current picture.
		if (APawn* Pawn = Player->GetPawn())
		{
			Pawn->SetActorLocation(GameCamera->GetActorLocation());
			Player->SetControlRotation(GameCamera->GetActorRotation());
			Player->SetViewTarget(Pawn);
		}
		return;
	}
	Player->SetViewTarget(GameCamera);
}

TArray<FECCameraRig> AECSceneDirector::PresetRigs() const
{
	if (Scene.Cameras.Num() > 0) { return Scene.Cameras; }
	const double Km = FMath::Max(2.0, Scene.RadiusKm);
	const FECSceneEvent* Lead = Scene.Focus();
	FVector Hazard = FVector::ZeroVector, Town = FVector::ZeroVector;
	if (Lead && FMath::Max(FMath::Abs(Lead->EastKm), FMath::Abs(Lead->NorthKm)) < Km) { Hazard = FVector(Lead->EastKm, Lead->NorthKm, 0.0); }
	double Largest = 0.0;
	for (const FECSceneCity& C : Scene.Cities)
	{
		if (C.Info.Population > Largest) { Largest = C.Info.Population; Town = FVector(C.EastKm, C.NorthKm, C.Info.ElevationM); }
	}
	if (Largest <= 0.0) { Town = Hazard; }
	Hazard.Z = Terrain ? FMath::Max(0.0, Terrain->HeightM(Hazard.X, Hazard.Y)) : 0.0;
	const auto Rig = [](const TCHAR* Mode, const FVector& From, const FVector& To, float Focal, const TCHAR* Move)
	{
		FECCameraRig Out;
		Out.Mode = Mode;
		Out.Position = From;
		Out.LookAt = To;
		Out.FocalLengthMm = Focal;
		Out.Move = Move;
		return Out;
	};
	FECCameraRig Street = Rig(TEXT("street"), Town + FVector(-0.6, -0.4, 0.0), Town + FVector(0.0, 0.0, 25.0), 24.f, TEXT("walk"));
	Street.bSnapToGround = true;
	return {
		Rig(TEXT("satellite"), Hazard + FVector(0.0, -0.1 * Km, 2200.0 * Km), Hazard, 35.f, TEXT("static")),
		Rig(TEXT("aerial"), Hazard + FVector(0.25 * Km, -0.25 * Km, 80.0 * Km), Hazard, 24.f, TEXT("orbit")),
		Street,
		Rig(TEXT("radar"), Hazard + FVector(0.0, -0.001, 2000.0 * Km), Hazard, 35.f, TEXT("static")),
		Rig(TEXT("news"), Town + FVector(0.4, -3.0, 480.0), Town, 85.f, TEXT("slow_orbit"))
	};
}

void AECSceneDirector::PlaceGameCamera(double Seconds)
{
	if (!IsValid(GameCamera) || CameraMode == TEXT("free")) { return; }
	for (const FECCameraRig& Rig : PresetRigs())
	{
		if (Rig.Mode == CameraMode) { GameCamera->ApplyRig(Rig, Terrain, Seconds); return; }
	}
}
