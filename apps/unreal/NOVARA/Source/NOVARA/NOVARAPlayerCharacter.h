#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "NOVARAPlayerCharacter.generated.h"

class UInputComponent;
class USpringArmComponent;
class UCameraComponent;

UCLASS()
class NOVARA_API ANOVARAPlayerCharacter : public ACharacter
{
    GENERATED_BODY()

public:
    ANOVARAPlayerCharacter();

    /** Trace from the camera and invoke an interactable target. Safe to call from a mobile UI button. */
    UFUNCTION(BlueprintCallable, Category = "NOVARA|Interaction")
    void TryInteract();

protected:
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

    void MoveForward(float Value);
    void MoveRight(float Value);
    void Turn(float Value);
    void LookUp(float Value);
    void InteractPressed();

private:
    UPROPERTY(VisibleAnywhere, Category = "NOVARA|Camera")
    TObjectPtr<USpringArmComponent> CameraBoom;

    UPROPERTY(VisibleAnywhere, Category = "NOVARA|Camera")
    TObjectPtr<UCameraComponent> FollowCamera;

    UPROPERTY(EditDefaultsOnly, Category = "NOVARA|Interaction", meta = (ClampMin = "100.0", ClampMax = "1000.0"))
    float InteractionDistance = 350.0f;
};
