#include "NOVARAMiraNPC.h"

#include "Components/CapsuleComponent.h"

ANOVARAMiraNPC::ANOVARAMiraNPC()
{
    PrimaryActorTick.bCanEverTick = false;

    InteractionCollision = CreateDefaultSubobject<UCapsuleComponent>(TEXT("InteractionCollision"));
    SetRootComponent(InteractionCollision);
    InteractionCollision->InitCapsuleSize(48.0f, 110.0f);
    InteractionCollision->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
    InteractionCollision->SetCollisionObjectType(ECC_WorldDynamic);
    InteractionCollision->SetCollisionResponseToAllChannels(ECR_Ignore);
    InteractionCollision->SetCollisionResponseToChannel(ECC_Visibility, ECR_Block);

    FNOVARAMiraTopic IslandTopic;
    IslandTopic.TopicId = TEXT("island");
    IslandTopic.PlayerPrompt = FText::FromString(TEXT("What is this island?"));
    IslandTopic.MiraResponse = FText::FromString(TEXT("Havenstead is small, but it has endured more storms than I can count. The old stones inland are older than our village."));

    FNOVARAMiraTopic SeaTopic;
    SeaTopic.TopicId = TEXT("restless_sea");
    SeaTopic.PlayerPrompt = FText::FromString(TEXT("Why is the sea restless?"));
    SeaTopic.MiraResponse = FText::FromString(TEXT("Fisherfolk have heard a low note beneath the waves. I cannot explain it, and I will not pretend to know more than I do."));

    FNOVARAMiraTopic HerbsTopic;
    HerbsTopic.TopicId = TEXT("herbs");
    HerbsTopic.PlayerPrompt = FText::FromString(TEXT("Can you tell me about local herbs?"));
    HerbsTopic.MiraResponse = FText::FromString(TEXT("Look for silverleaf near the shaded stream and sunmint on the open slopes. Take only what you need; the island grows slowly after a hard winter."));

    Topics = { IslandTopic, SeaTopic, HerbsTopic };
}

void ANOVARAMiraNPC::Interact_Implementation(AActor* InteractingActor)
{
    if (!IsValid(InteractingActor))
    {
        return;
    }

    FNOVARAMiraDialoguePayload Payload;
    Payload.NPCId = NPCId;
    Payload.DisplayName = DisplayName;
    Payload.Role = Role;
    Payload.OpeningLine = OpeningLine;
    Payload.StoryState = StoryState;
    Payload.Topics = Topics;

    OnDialogueRequested.Broadcast(Payload);
}
