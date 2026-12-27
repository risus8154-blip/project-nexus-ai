#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "NOVARAHavensteadBlockout.generated.h"

/**
 * Lightweight, runtime-generated Havenstead greybox.
 * Replace these primitive meshes with authored Nanite/LOD assets after the
 * Android performance budget and world scale have been validated.
 */
UCLASS()
class NOVARA_API ANOVARAHavensteadBlockout : public AActor
{
    GENERATED_BODY()

public:
    ANOVARAHavensteadBlockout();

protected:
    virtual void BeginPlay() override;

private:
    void SpawnPrimitive(UStaticMesh* Mesh, const FVector& Location,
        const FVector& Scale, const FRotator& Rotation = FRotator::ZeroRotator);
    UPROPERTY()
    TObjectPtr<USceneComponent> SceneRoot;

    UPROPERTY()
    TObjectPtr<UStaticMesh> CubeMesh;

    UPROPERTY()
    TObjectPtr<UStaticMesh> CylinderMesh;

    UPROPERTY()
    TObjectPtr<UStaticMesh> SphereMesh;

    UPROPERTY()
    TObjectPtr<UStaticMesh> PlaneMesh;
};
