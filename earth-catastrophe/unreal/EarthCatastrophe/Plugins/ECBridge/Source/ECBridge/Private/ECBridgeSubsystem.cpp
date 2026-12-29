#include "ECBridgeSubsystem.h"
#include "ECBridgeLog.h"
#include "ECJson.h"
#include "HAL/PlatformTime.h"
#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"

void UECBridgeSubsystem::Deinitialize()
{
	Disconnect();
	Super::Deinitialize();
}

void UECBridgeSubsystem::Connect()
{
	Disconnect();
	ServerUrl.RemoveFromEnd(TEXT("/"));
	bWanted = true;
	Cursor.Reset();
	NextPoll = 0.0;
	Ticker = FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateUObject(this, &UECBridgeSubsystem::Tick));
}

void UECBridgeSubsystem::Disconnect()
{
	if (Ticker.IsValid())
	{
		FTSTicker::GetCoreTicker().RemoveTicker(Ticker);
		Ticker.Reset();
	}
	++Generation;
	bWanted = false;
	bPolling = false;
	SetConnected(false, TEXT("disconnected"));
}

void UECBridgeSubsystem::SetConnected(bool bNow, const FString& Message)
{
	if (bConnected == bNow) { return; }
	bConnected = bNow;
	UE_LOG(LogECBridge, Log, TEXT("Bridge %s: %s"), bNow ? TEXT("connected") : TEXT("lost"), *Message);
	OnConnectionChanged.Broadcast(bNow, Message);
}

void UECBridgeSubsystem::Send(const FString& Verb, const FString& Path, const FString& Body, FReply Done)
{
	const TSharedRef<IHttpRequest, ESPMode::ThreadSafe> Request = FHttpModule::Get().CreateRequest();
	Request->SetVerb(Verb);
	Request->SetURL(ServerUrl + Path);
	if (!Body.IsEmpty())
	{
		Request->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
		Request->SetContentAsString(Body);
	}
	const int32 Asked = Generation;
	Request->OnProcessRequestComplete().BindWeakLambda(this, [this, Asked, Path, Done](FHttpRequestPtr, FHttpResponsePtr Response, bool bOk)
	{
		if (Asked != Generation) { return; }
		TSharedPtr<FJsonObject> Message;
		if (bOk && Response.IsValid())
		{
			Message = ECJson::Parse(Response->GetContentAsString());
			if (Response->GetResponseCode() != 200)
			{
				FString Error, Detail;
				ECJson::Get(Message, TEXT("error"), Error);
				ECJson::Get(Message, TEXT("message"), Detail);
				UE_LOG(LogECBridge, Warning, TEXT("%s: %d %s %s"), *Path, Response->GetResponseCode(), *Error, *Detail);
				Message.Reset();
			}
		}
		if (Done) { Done(Message); }
	});
	Request->ProcessRequest();
}

void UECBridgeSubsystem::Post(const FString& Path, const FString& Body)
{
	Send(TEXT("POST"), Path, Body.IsEmpty() ? FString(TEXT("{}")) : Body, nullptr);
}

bool UECBridgeSubsystem::Tick(float DeltaSeconds)
{
	if (bWanted && !bPolling && FPlatformTime::Seconds() >= NextPoll) { Poll(); }
	return true;
}

void UECBridgeSubsystem::Poll()
{
	bPolling = true;
	const FString Path = Cursor.IsEmpty() ? FString(TEXT("/v1/delta")) : TEXT("/v1/delta?since=") + Cursor;
	Send(TEXT("GET"), Path, FString(), [this](const TSharedPtr<FJsonObject>& Message)
	{
		bPolling = false;
		FString Format;
		double Version = 0.0;
		ECJson::Get(Message, TEXT("format"), Format);
		ECJson::Get(Message, TEXT("version"), Version);
		if (!Message.IsValid() || Format != TEXT("earth-catastrophe-bridge") || Version > 1.0)
		{
			NextPoll = FPlatformTime::Seconds() + 2.0;
			SetConnected(false, Message.IsValid() ? TEXT("unknown protocol version") : TEXT("no answer"));
			return;
		}
		NextPoll = FPlatformTime::Seconds() + FMath::Max(0.02f, PollInterval);
		ECJson::ReadSource(Message, Source);
		ECJson::Get(Message, TEXT("cursor"), Cursor);
		const TSharedPtr<FJsonObject> Snapshot = ECJson::Child(Message, TEXT("snapshot"));
		if (Snapshot.IsValid()) { ApplySnapshot(Snapshot); }
		for (const TSharedPtr<FJsonObject>& Delta : ECJson::Children(Message, TEXT("deltas"))) { ApplyDelta(Delta); }
		SetConnected(true, ServerUrl);
	});
}

void UECBridgeSubsystem::ApplyCity(const TSharedPtr<FJsonObject>& Row)
{
	int32 Id = -1;
	ECJson::Get(Row, TEXT("id"), Id);
	if (Id < 0) { return; }
	ECJson::ReadCityState(Row, Cities.FindOrAdd(Id));
	const FECCityState Copy = Cities[Id];
	OnCityStateChanged.Broadcast(Copy);
}

void UECBridgeSubsystem::ApplySnapshot(const TSharedPtr<FJsonObject>& Message)
{
	const TMap<int32, FECEvent> Before = MoveTemp(Events);
	Events.Reset();
	Cities.Reset();
	Globals.Reset();
	for (const TSharedPtr<FJsonObject>& Row : ECJson::Children(Message, TEXT("events")))
	{
		FECEvent Event;
		ECJson::ReadEvent(Row, Event);
		Events.Add(Event.Id, Event);
	}
	const TSharedPtr<FJsonObject> GlobalValues = ECJson::Child(Message, TEXT("globals"));
	if (GlobalValues.IsValid())
	{
		for (const auto& Pair : GlobalValues->Values)
		{
			if (Pair.Value.IsValid() && Pair.Value->Type == EJson::Number) { Globals.Add(FName(*Pair.Key), Pair.Value->AsNumber()); }
		}
	}
	ECJson::ReadTime(ECJson::Child(Message, TEXT("time")), Time);

	for (const TPair<int32, FECEvent>& Old : Before)
	{
		if (!Events.Contains(Old.Key)) { OnEventEnded.Broadcast(Old.Value); }
	}
	for (const FECEvent& Event : GetEvents())
	{
		if (Before.Contains(Event.Id)) { OnEventUpdated.Broadcast(Event); }
		else { OnEventStarted.Broadcast(Event); }
	}
	for (const TSharedPtr<FJsonObject>& Row : ECJson::Children(ECJson::Child(Message, TEXT("cities")), TEXT("rows"))) { ApplyCity(Row); }
	OnTimeChanged.Broadcast(Time);
}

void UECBridgeSubsystem::ApplyDelta(const TSharedPtr<FJsonObject>& Message)
{
	const TSharedPtr<FJsonObject> Changes = ECJson::Child(Message, TEXT("events"));
	const TSharedPtr<FJsonObject> GlobalValues = ECJson::Child(Message, TEXT("globals"));
	if (GlobalValues.IsValid())
	{
		for (const auto& Pair : GlobalValues->Values)
		{
			if (Pair.Value.IsValid() && Pair.Value->Type == EJson::Number) { Globals.Add(FName(*Pair.Key), Pair.Value->AsNumber()); }
		}
	}
	ECJson::ReadTime(ECJson::Child(Message, TEXT("time")), Time);

	for (const TSharedPtr<FJsonObject>& Row : ECJson::Children(Changes, TEXT("created")))
	{
		FECEvent Event;
		ECJson::ReadEvent(Row, Event);
		Events.Add(Event.Id, Event); // an event that is already over is removed again below
		OnEventStarted.Broadcast(Event);
	}
	for (const TSharedPtr<FJsonObject>& Row : ECJson::Children(Changes, TEXT("updated")))
	{
		int32 Id = -1;
		ECJson::Get(Row, TEXT("id"), Id);
		FECEvent* Known = Events.Find(Id);
		if (!Known) { continue; }
		const FName OldPhase = Known->Phase;
		ECJson::ReadEvent(Row, *Known);
		const FECEvent Event = *Known; // listeners may change the map
		if (Event.Phase != OldPhase) { OnEventPhaseChanged.Broadcast(Event, OldPhase); }
		OnEventUpdated.Broadcast(Event);
	}
	for (const TSharedPtr<FJsonObject>& Row : ECJson::Children(Changes, TEXT("ended")))
	{
		int32 Id = -1;
		ECJson::Get(Row, TEXT("id"), Id);
		FECEvent Event;
		Events.RemoveAndCopyValue(Id, Event);
		const FName OldPhase = Event.Phase;
		ECJson::ReadEvent(Row, Event);
		if (Event.Phase != OldPhase) { OnEventPhaseChanged.Broadcast(Event, OldPhase); }
		OnEventEnded.Broadcast(Event);
	}
	for (const TSharedPtr<FJsonObject>& Row : ECJson::Children(Message, TEXT("cities"))) { ApplyCity(Row); }
	for (const TSharedPtr<FJsonObject>& Row : ECJson::Children(Message, TEXT("signals")))
	{
		FECSignal Signal;
		ECJson::Get(Row, TEXT("t"), Signal.Tick);
		ECJson::Get(Row, TEXT("name"), Signal.Name);
		ECJson::Get(Row, TEXT("eventId"), Signal.EventId);
		Signal.Json = ECJson::ToText(Row);
		OnSignal.Broadcast(Signal);
	}
	OnTimeChanged.Broadcast(Time);
}

TArray<FECEvent> UECBridgeSubsystem::GetEvents() const
{
	TArray<FECEvent> Out;
	Events.GenerateValueArray(Out);
	Out.Sort([](const FECEvent& A, const FECEvent& B) { return A.Id < B.Id; });
	return Out;
}

bool UECBridgeSubsystem::FindEvent(int32 EventId, FECEvent& Event) const
{
	const FECEvent* Found = Events.Find(EventId);
	if (Found) { Event = *Found; }
	return Found != nullptr;
}

bool UECBridgeSubsystem::FindCityState(int32 CityId, FECCityState& City) const
{
	const FECCityState* Found = Cities.Find(CityId);
	if (Found) { City = *Found; }
	return Found != nullptr;
}

float UECBridgeSubsystem::GetGlobal(FName Name, float Default) const
{
	const double* Found = Globals.Find(Name);
	return Found ? static_cast<float>(*Found) : Default;
}

void UECBridgeSubsystem::NewSession(const FString& Seed, const FString& Scenario)
{
	const TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
	if (!Seed.IsEmpty()) { Body->SetStringField(TEXT("seed"), Seed); }
	if (!Scenario.IsEmpty()) { Body->SetStringField(TEXT("scenario"), Scenario); }
	Post(TEXT("/v1/session"), ECJson::ToText(Body));
}

void UECBridgeSubsystem::StepHours(int32 Hours)
{
	Post(FString::Printf(TEXT("/v1/step?ticks=%d"), FMath::Clamp(Hours, 1, 24000)), FString());
}

void UECBridgeSubsystem::SetSpeed(float HoursPerSecond)
{
	Post(TEXT("/v1/speed?ticksPerSecond=") + FString::SanitizeFloat(FMath::Max(0.f, HoursPerSecond)), FString());
}

void UECBridgeSubsystem::Pause()
{
	Post(TEXT("/v1/pause"), FString());
}

void UECBridgeSubsystem::Resume()
{
	Post(TEXT("/v1/resume"), FString());
}

void UECBridgeSubsystem::SendCommand(const FString& Type, const FString& PayloadJson)
{
	const TSharedPtr<FJsonObject> Payload = PayloadJson.IsEmpty() ? MakeShared<FJsonObject>().ToSharedPtr() : ECJson::Parse(PayloadJson);
	if (!Payload.IsValid())
	{
		UE_LOG(LogECBridge, Warning, TEXT("Command %s: the payload is not a JSON object"), *Type);
		return;
	}
	const TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
	Body->SetStringField(TEXT("type"), Type);
	Body->SetObjectField(TEXT("payload"), Payload);
	Body->SetStringField(TEXT("by"), TEXT("unreal"));
	Post(TEXT("/v1/command"), ECJson::ToText(Body));
}

void UECBridgeSubsystem::RequestEventScene(int32 EventId, float RadiusKm, int32 Tick)
{
	FString Path = FString::Printf(TEXT("/v1/scene?event=%d&samples=65"), EventId);
	if (RadiusKm > 0.f) { Path += FString::Printf(TEXT("&radius=%.2f"), RadiusKm); }
	if (Tick >= 0) { Path += FString::Printf(TEXT("&tick=%d"), Tick); }
	Send(TEXT("GET"), Path, FString(), [this](const TSharedPtr<FJsonObject>& Message)
	{
		if (!Message.IsValid()) { return; }
		FECSceneState Scene;
		ECJson::ReadLocalScene(Message, Scene);
		OnScene.Broadcast(Scene);
	});
}

void UECBridgeSubsystem::RequestPlaceScene(double Latitude, double Longitude, float RadiusKm, int32 Tick)
{
	FString Path = FString::Printf(TEXT("/v1/scene?lat=%.4f&lon=%.4f&radius=%.2f&samples=65"), Latitude, Longitude, FMath::Max(1.f, RadiusKm));
	if (Tick >= 0) { Path += FString::Printf(TEXT("&tick=%d"), Tick); }
	Send(TEXT("GET"), Path, FString(), [this](const TSharedPtr<FJsonObject>& Message)
	{
		if (!Message.IsValid()) { return; }
		FECSceneState Scene;
		ECJson::ReadLocalScene(Message, Scene);
		OnScene.Broadcast(Scene);
	});
}

void UECBridgeSubsystem::RequestTerrain(const FString& Path)
{
	Send(TEXT("GET"), Path, FString(), [this](const TSharedPtr<FJsonObject>& Message)
	{
		FECTerrainPatch Patch;
		ECJson::ReadTerrain(ECJson::Child(Message, TEXT("terrain")), Patch);
		if (Patch.N > 0) { OnTerrain.Broadcast(Patch); }
	});
}

void UECBridgeSubsystem::RequestWorld()
{
	Send(TEXT("GET"), TEXT("/v1/world?layers=elevation&countries=0"), FString(), [this](const TSharedPtr<FJsonObject>& Message)
	{
		if (!Message.IsValid()) { return; }
		CityInfos.Reset();
		for (const TSharedPtr<FJsonObject>& Row : ECJson::Children(Message, TEXT("cities"))) { ECJson::ReadCityInfo(Row, CityInfos.AddDefaulted_GetRef()); }
		int32 W = 0, H = 0;
		TArray<float> Values;
		if (ECJson::DecodeField(ECJson::Child(ECJson::Child(Message, TEXT("layers")), TEXT("elevation")), W, H, Values)) { OnElevation.Broadcast(W, H, Values); }
	});
}
