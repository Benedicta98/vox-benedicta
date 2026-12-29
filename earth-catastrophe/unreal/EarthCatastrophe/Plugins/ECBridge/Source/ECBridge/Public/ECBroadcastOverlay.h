// Broadcast graphics of the fictional channel "Meridian", built in C++ (no widget asset needed).
// The label strip cannot be hidden or emptied.
// WRITTEN BUT NEVER COMPILED (no Unreal Engine in the authoring environment).
#pragma once

#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "ECBridgeTypes.h"
#include "ECBroadcastOverlay.generated.h"

class UTextBlock;

UCLASS()
class ECBRIDGE_API UECBroadcastOverlay : public UUserWidget
{
	GENERATED_BODY()

public:
	UFUNCTION(BlueprintCallable, Category = "Earth Catastrophe")
	void ShowScene(const FECSceneState& Scene, FName CameraMode);

protected:
	virtual TSharedRef<SWidget> RebuildWidget() override;

private:
	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> LabelText;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> ClockText;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> HeadlineText;

	UPROPERTY(Transient)
	TObjectPtr<UTextBlock> FactsText;
};
