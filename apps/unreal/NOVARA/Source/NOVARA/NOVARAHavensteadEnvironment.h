#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "NOVARAHavensteadEnvironment.generated.h"

class UInstancedStaticMeshComponent;

/**
 * Lightweight, code-generated Havenstead blockout for the first native-client
 * milestone. Replace these primitives with authored Nanite/LOD assets later.
 */
UCLASS()
class NOVARA_API ANOVARAHavensteadEnvironment : public AActor
{
    GENERATED_BODY()

public:
    ANOVARAHavensteadEnvironment();

private:
    UPROPERTY(VisibleAnywhere, Category = "NOVARA|Havenstead")
    TObjectPtr<USceneComponent> SceneRoot;

    UPROPERTY(VisibleAnywhere, Category = "NOVARA|Havenstead")
    TObjectPtr<UInstancedStaticMeshComponent> IslandGround;

    UPROPERTY(VisibleAnywhere, Category = "NOVARA|Havenstead")
    TObjectPtr<UInstancedStaticMeshComponent> Ocean;

    UPROPERTY(VisibleAnywhere, Category = "NOVARA|Havenstead")
    TObjectPtr<UInstancedStaticMeshComponent> TreeTrunks;

    UPROPERTY(VisibleAnywhere, Category = "NOVARA|Havenstead")
    TObjectPtr<UInstancedStaticMeshComponent> TreeCanopies;

    UPROPERTY(VisibleAnywhere, Category = "NOVARA|Havenstead")
    TObjectPtr<UInstancedStaticMeshComponent> Rocks;

    UPROPERTY(VisibleAnywhere, Category = "NOVARA|Havenstead")
    TObjectPtr<UInstancedStaticMeshComponent> Buildings;

    UPROPERTY(VisibleAnywhere, Category = "NOVARA|Havenstead")
    TObjectPtr<UInstancedStaticMeshComponent> Roofs;

    void AddInstance(UInstancedStaticMeshComponent* Component, const FVector& Location,
        const FRotator& Rotation, const FVector& Scale) const;
};
