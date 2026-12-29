#include "ECCameraRig.h"
#include "CineCameraComponent.h"
#include "Components/TextRenderComponent.h"
#include "ECGeo.h"
#include "ECTerrain.h"
#include "Materials/MaterialInterface.h"

AECCameraRig::AECCameraRig(const FObjectInitializer& ObjectInitializer)
	: Super(ObjectInitializer)
{
	UCineCameraComponent* Camera = GetCineCameraComponent();
	Camera->Filmback.SensorWidth = 36.f;
	Camera->Filmback.SensorHeight = 20.25f; // 16:9
	Camera->FocusSettings.FocusMethod = ECameraFocusMethod::Disable; // the label must stay sharp

	Label = CreateDefaultSubobject<UTextRenderComponent>(TEXT("SimulationLabel"));
	Label->SetupAttachment(Camera);
	Label->SetRelativeRotation(FRotator(0.0, 180.0, 0.0)); // text faces +X: turn it towards the lens
	Label->SetHorizontalAlignment(EHTA_Left);
	Label->SetVerticalAlignment(EVRTA_TextTop);
	Label->SetTextRenderColor(FColor::White);
	Label->SetCastShadow(false);
	Label->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Label->SetText(FText::FromString(TEXT("Fikt\u00EDv szimul\u00E1ci\u00F3 / Fictional simulation")));
}

void AECCameraRig::OnConstruction(const FTransform& Transform)
{
	Super::OnConstruction(Transform);
	if (UMaterialInterface* Material = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/EarthCatastrophe/Materials/M_EC_Label.M_EC_Label"), nullptr, LOAD_NoWarn | LOAD_Quiet))
	{
		Label->SetTextMaterial(Material);
	}
	FitLabel();
}

void AECCameraRig::FitLabel()
{
	const UCineCameraComponent* Camera = GetCineCameraComponent();
	const double Distance = 60.0; // cm in front of the lens
	const double Width = Distance * Camera->Filmback.SensorWidth / FMath::Max(4.f, Camera->CurrentFocalLength);
	const double Height = Width * Camera->Filmback.SensorHeight / Camera->Filmback.SensorWidth;
	Label->SetRelativeLocation(FVector(Distance, -0.47 * Width, 0.46 * Height));
	Label->SetWorldSize(static_cast<float>(0.032 * Height));
	Label->SetVisibility(true);
	Label->SetHiddenInGame(false);
}

void AECCameraRig::SetLabel(const FString& Disclaimer, const FString& Details)
{
	const FString Always = Disclaimer.IsEmpty() ? FString(TEXT("Fikt\u00EDv szimul\u00E1ci\u00F3 / Fictional simulation")) : Disclaimer;
	Label->SetText(FText::FromString(Details.IsEmpty() ? Always : Always + TEXT("<br>") + Details));
	FitLabel();
}

void AECCameraRig::SetShake(const FVector& Offset)
{
	// World-space offset of the camera component; the actor itself stays where Sequencer or the rig put it.
	GetCineCameraComponent()->SetRelativeLocation(GetActorTransform().InverseTransformVectorNoScale(Offset));
}

void AECCameraRig::ApplyRig(const FECCameraRig& Rig, const AECTerrain* Terrain, double Seconds)
{
	Mode = Rig.Mode;
	FVector Position = Rig.Position;
	const FVector Target = Rig.LookAt;
	if (Rig.Move == TEXT("orbit") || Rig.Move == TEXT("slow_orbit"))
	{
		// Turn the preset around its target.
		const double A = FMath::DegreesToRadians(Seconds * (Rig.Move == TEXT("orbit") ? 3.0 : 0.6));
		const FVector D = Position - Target;
		Position.X = Target.X + D.X * FMath::Cos(A) + D.Y * FMath::Sin(A);
		Position.Y = Target.Y - D.X * FMath::Sin(A) + D.Y * FMath::Cos(A);
	}
	if (Terrain)
	{
		const double Ground = FMath::Max(0.0, Terrain->HeightM(Position.X, Position.Y));
		Position.Z = Rig.bSnapToGround ? Ground + 1.7 : FMath::Max(Position.Z, Ground + 30.0);
	}
	const FVector From = UECGeo::LocalToWorld(Position.X, Position.Y, Position.Z), To = UECGeo::LocalToWorld(Target.X, Target.Y, Target.Z);
	SetActorLocationAndRotation(From, (To - From).Rotation());
	// The orthographic radar view is approximated with the same picture width from the same height.
	double Focal = Rig.FocalLengthMm;
	if (Rig.bOrthographic && Rig.OrthoWidthKm > 0.f) { Focal = 36.0 * FMath::Max(1.0, (From - To).Size() / 100000.0) / Rig.OrthoWidthKm; }
	GetCineCameraComponent()->SetCurrentFocalLength(static_cast<float>(FMath::Clamp(Focal, 8.0, 400.0)));
	FitLabel();
}
