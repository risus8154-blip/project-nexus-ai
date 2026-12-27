#include "NOVARAGameMode.h"
#include "NOVARAPlayerCharacter.h"

ANOVARAGameMode::ANOVARAGameMode()
{
    DefaultPawnClass = ANOVARAPlayerCharacter::StaticClass();
}
