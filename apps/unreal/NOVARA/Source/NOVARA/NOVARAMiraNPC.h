#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "NOVARAInteractable.h"
#include "NOVARAMiraNPC.generated.h"

USTRUCT(BlueprintType)
struct FNOVARAMiraTopic
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "NOVARA|NPC")
    FName TopicId = NAME_None;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "NOVARA|NPC")
    FText PlayerPrompt;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "NOVARA|NPC")
    FText MiraResponse;
};

USTRUCT(BlueprintType)
struct FNOVARAMiraDialoguePayload
{
    GENERATED_BODY()

    UPROPERTY(BlueprintReadOnly, Category = "NOVARA|NPC")
    FName NPCId = TEXT("mira_havenstead");

    UPROPERTY(BlueprintReadOnly, Category = "NOVARA|NPC")
    FText DisplayName;

    UPROPERTY(BlueprintReadOnly, Category = "NOVARA|NPC")
    FText Role;

    UPROPERTY(BlueprintReadOnly, Category = "NOVARA|NPC")
    FText OpeningLine;

    UPROPERTY(BlueprintReadOnly, Category = "NOVARA|NPC")
    FName StoryState;

    UPROPERTY(BlueprintReadOnly, Category = "NOVARA|NPC")
    TArray<FNOVARAMiraTopic> Topics;
};

DECLARE_DYNAMIC_MULTICAST_DELEGATE_OneParam(
    FNOVARAMiraDialogueRequested,
    const FNOVARAMiraDialoguePayload&,
    Dialogue
);

/**
 * First Havenstead story NPC. Interaction only requests a dialogue presentation;
 * it never grants items, changes NOVARA balances, or mutates player state.
 */
UCLASS(Blueprintable)
class NOVARA_API ANOVARAMiraNPC : public AActor, public INOVARAInteractable
{
    GENERATED_BODY()

public:
    ANOVARAMiraNPC();

    virtual void Interact_Implementation(AActor* InteractingActor) override;

    UPROPERTY(BlueprintAssignable, Category = "NOVARA|NPC")
    FNOVARAMiraDialogueRequested OnDialogueRequested;

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "NOVARA|NPC")
    FName NPCId = TEXT("mira_havenstead");

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "NOVARA|NPC")
    FText DisplayName = FText::FromString(TEXT("Mira"));

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "NOVARA|NPC")
    FText Role = FText::FromString(TEXT("Havenstead's village herbalist"));

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "NOVARA|NPC")
    FText OpeningLine = FText::FromString(TEXT("The sea has been restless lately. Have you noticed?"));

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "NOVARA|NPC")
    FName StoryState = TEXT("first_meeting");

    UPROPERTY(EditAnywhere, BlueprintReadOnly, Category = "NOVARA|NPC")
    TArray<FNOVARAMiraTopic> Topics;

protected:
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "NOVARA|NPC")
    TObjectPtr<class UCapsuleComponent> InteractionCollision;
};
