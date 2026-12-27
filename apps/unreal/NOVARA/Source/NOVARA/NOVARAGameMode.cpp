#include "NOVARAGameMode.h"

#include "NOVARAPlayerCharacter.h"
#include "NOVARAHavensteadEnvironment.h"
#include "Engine/World.h"

ANOVARAGameMode::ANOVARAGameMode()
{
    DefaultPawnClass = ANOVARAPlayerCharacter::StaticClass();
}

void ANOVARAGameMode::BeginPlay()
{
    Super::BeginPlay();

    // Generate the first Havenstead blockout automatically for the test map.
    if (UWorld* World = GetWorld())
    {
        FActorSpawnParameters SpawnParameters;
        SpawnParameters.SpawnCollisionHandlingOverride =
            ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
        World->SpawnActor<ANOVARAHavensteadEnvironment>(
            ANOVARAHavensteadEnvironment::StaticClass(),
            FVector::ZeroVector, FRotator::ZeroRotator, SpawnParameters);
    }
}
