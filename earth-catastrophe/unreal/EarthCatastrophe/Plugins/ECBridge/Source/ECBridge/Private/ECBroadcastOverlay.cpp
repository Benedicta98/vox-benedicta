#include "ECBroadcastOverlay.h"
#include "Blueprint/WidgetTree.h"
#include "Components/Border.h"
#include "Components/CanvasPanel.h"
#include "Components/CanvasPanelSlot.h"
#include "Components/TextBlock.h"
#include "Components/VerticalBox.h"
#include "Styling/CoreStyle.h"

static const TCHAR* const FictionLabel = TEXT("Fikt\u00EDv szimul\u00E1ci\u00F3 / Fictional simulation");

/** Hungarian event names for the headline. */
static FString EventLabel(FName Kind, FName Type)
{
	if (Kind == TEXT("earthquake")) { return TEXT("F\u00F6ldreng\u00E9s"); }
	if (Kind == TEXT("tsunami")) { return TEXT("Sz\u00F6k\u0151\u00E1r"); }
	if (Kind == TEXT("flood")) { return TEXT("\u00C1rv\u00EDz"); }
	if (Kind == TEXT("cyclone")) { return TEXT("Tr\u00F3pusi ciklon"); }
	if (Kind == TEXT("volcano")) { return TEXT("Vulk\u00E1nkit\u00F6r\u00E9s"); }
	if (Kind == TEXT("wildfire")) { return TEXT("Erd\u0151t\u0171z"); }
	return Type.ToString().Replace(TEXT("_"), TEXT(" "));
}

TSharedRef<SWidget> UECBroadcastOverlay::RebuildWidget()
{
	if (!WidgetTree->RootWidget)
	{
		UCanvasPanel* Root = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("Root"));
		WidgetTree->RootWidget = Root;
		const auto Text = [this](const TCHAR* Style, int32 Size)
		{
			UTextBlock* Block = WidgetTree->ConstructWidget<UTextBlock>();
			Block->SetFont(FCoreStyle::GetDefaultFontStyle(Style, Size));
			Block->SetColorAndOpacity(FSlateColor(FLinearColor::White));
			return Block;
		};
		const auto Box = [this, Root](UWidget* Content, const FLinearColor& Color, const FAnchors& Anchor, const FVector2D& Alignment, const FVector2D& Position)
		{
			UBorder* Border = WidgetTree->ConstructWidget<UBorder>();
			Border->SetBrushColor(Color);
			Border->SetPadding(FMargin(16.f, 8.f));
			Border->SetContent(Content);
			UCanvasPanelSlot* BoxSlot = Root->AddChildToCanvas(Border);
			BoxSlot->SetAnchors(Anchor);
			BoxSlot->SetAlignment(Alignment);
			BoxSlot->SetPosition(Position);
			BoxSlot->SetAutoSize(true);
		};
		LabelText = Text(TEXT("Bold"), 18);
		LabelText->SetText(FText::FromString(FictionLabel));
		ClockText = Text(TEXT("Regular"), 16);
		HeadlineText = Text(TEXT("Bold"), 26);
		FactsText = Text(TEXT("Regular"), 16);
		UVerticalBox* Lower = WidgetTree->ConstructWidget<UVerticalBox>();
		Lower->AddChildToVerticalBox(HeadlineText);
		Lower->AddChildToVerticalBox(FactsText);
		Box(LabelText, FLinearColor(0.55f, 0.02f, 0.02f, 0.95f), FAnchors(0.f, 0.f), FVector2D(0.0, 0.0), FVector2D(32.0, 28.0));
		Box(ClockText, FLinearColor(0.01f, 0.015f, 0.03f, 0.85f), FAnchors(1.f, 0.f), FVector2D(1.0, 0.0), FVector2D(-32.0, 28.0));
		Box(Lower, FLinearColor(0.01f, 0.015f, 0.03f, 0.85f), FAnchors(0.f, 1.f), FVector2D(0.0, 1.0), FVector2D(32.0, -48.0));
	}
	return Super::RebuildWidget();
}

void UECBroadcastOverlay::ShowScene(const FECSceneState& Scene, FName CameraMode)
{
	if (!LabelText) { return; }
	const FString Label = Scene.Disclaimer.IsEmpty() ? FString(FictionLabel) : Scene.Disclaimer;
	LabelText->SetText(FText::FromString(Scene.Source.Label.IsEmpty() ? Label : Scene.Source.Label + TEXT("  \u00B7  ") + Label));
	SetVisibility(ESlateVisibility::HitTestInvisible);

	ClockText->SetText(FText::FromString(FString::Printf(TEXT("MERIDI\u00C1N  \u00B7  %s UTC  \u00B7  %s"), *Scene.DateIso.Left(16).Replace(TEXT("T"), TEXT(" ")), *CameraMode.ToString())));

	const FECSceneEvent* Lead = Scene.Focus();
	FString Headline = Scene.PlaceName, Facts;
	if (Lead)
	{
		const FECEvent& E = Lead->Event;
		Headline = EventLabel(Lead->Effects.Kind, E.Type);
		if (!E.Name.IsEmpty()) { Headline += TEXT(": ") + E.Name; }
		if (!Scene.PlaceName.IsEmpty()) { Headline += TEXT(" (") + Scene.PlaceName + TEXT(" t\u00E9rs\u00E9ge)"); }
		Facts = FString::Printf(TEXT("Halottak: %s   Kitelep\u00FCltek \u00E9s otthontalanok: %s"), *FText::AsNumber(FMath::RoundToInt64(E.Impact.Deaths)).ToString(), *FText::AsNumber(FMath::RoundToInt64(E.Impact.Displaced)).ToString());
	}
	HeadlineText->SetText(FText::FromString(Headline));
	FactsText->SetText(FText::FromString(Facts));
}
