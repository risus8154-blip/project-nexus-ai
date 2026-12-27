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
