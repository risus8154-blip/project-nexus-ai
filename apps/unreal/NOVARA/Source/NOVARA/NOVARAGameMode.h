#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "NOVARAGameMode.generated.h"

UCLASS()
class NOVARA_API ANOVARAGameMode : public AGameModeBase
{
    GENERATED_BODY()

public:
    ANOVARAGameMode();

protected:
    virtual void BeginPlay() override;
};
