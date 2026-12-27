#pragma once

#include "CoreMinimal.h"
#include "UObject/Interface.h"
#include "NOVARAInteractable.generated.h"

UINTERFACE(BlueprintType)
class NOVARA_API UNOVARAInteractable : public UInterface
{
    GENERATED_BODY()
};

/** Implement on NPCs, doors, harvest nodes and other world actors. */
class NOVARA_API INOVARAInteractable
{
    GENERATED_BODY()

public:
    UFUNCTION(BlueprintNativeEvent, BlueprintCallable, Category = "NOVARA|Interaction")
    void Interact(AActor* InteractingActor);
};
