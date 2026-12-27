#include "NOVARAHavensteadEnvironment.h"

#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "UObject/ConstructorHelpers.h"

ANOVARAHavensteadEnvironment::ANOVARAHavensteadEnvironment()
{
    PrimaryActorTick.bCanEverTick = false;

    SceneRoot = CreateDefaultSubobject<USceneComponent>(TEXT("SceneRoot"));
    SetRootComponent(SceneRoot);

    static ConstructorHelpers::FObjectFinder<UStaticMesh> PlaneMesh(
        TEXT("/Engine/BasicShapes/Plane.Plane"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeMesh(
        TEXT("/Engine/BasicShapes/Cube.Cube"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereMesh(
        TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> CylinderMesh(
        TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> ConeMesh(
        TEXT("/Engine/BasicShapes/Cone.Cone"));
    static ConstructorHelpers::FObjectFinder<UMaterialInterface> BasicMaterial(
        TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));

    auto MakeGroup = [this](const TCHAR* Name, UStaticMesh* Mesh, bool bCollision)
        -> UInstancedStaticMeshComponent*
    {
        UInstancedStaticMeshComponent* Group =
            CreateDefaultSubobject<UInstancedStaticMeshComponent>(Name);
        Group->SetupAttachment(SceneRoot);
        if (Mesh)
        {
            Group->SetStaticMesh(Mesh);
        }
        Group->SetCollisionEnabled(bCollision
            ? ECollisionEnabled::QueryAndPhysics
            : ECollisionEnabled::NoCollision);
        Group->SetCastShadow(true);
        Group->SetMobility(EComponentMobility::Static);
        return Group;
    };

    IslandGround = MakeGroup(TEXT("IslandGround"), PlaneMesh.Object, true);
    Ocean = MakeGroup(TEXT("Ocean"), PlaneMesh.Object, false);
    TreeTrunks = MakeGroup(TEXT("TreeTrunks"), CylinderMesh.Object, true);
    TreeCanopies = MakeGroup(TEXT("TreeCanopies"), SphereMesh.Object, false);
    Rocks = MakeGroup(TEXT("Rocks"), SphereMesh.Object, true);
    Buildings = MakeGroup(TEXT("Buildings"), CubeMesh.Object, true);
    Roofs = MakeGroup(TEXT("Roofs"), ConeMesh.Object, true);

    if (BasicMaterial.Object)
    {
        const auto SetTint = [this, &BasicMaterial](
            UInstancedStaticMeshComponent* Component, const FLinearColor& Tint)
        {
            UMaterialInstanceDynamic* Dynamic =
                UMaterialInstanceDynamic::Create(BasicMaterial.Object, this);
            if (Dynamic)
            {
                Dynamic->SetVectorParameterValue(TEXT("BaseColor"), Tint);
                Component->SetMaterial(0, Dynamic);
            }
        };

        SetTint(IslandGround, FLinearColor(0.20f, 0.34f, 0.16f));
        SetTint(Ocean, FLinearColor(0.035f, 0.24f, 0.34f));
        SetTint(TreeTrunks, FLinearColor(0.20f, 0.105f, 0.055f));
        SetTint(TreeCanopies, FLinearColor(0.12f, 0.31f, 0.12f));
        SetTint(Rocks, FLinearColor(0.27f, 0.30f, 0.29f));
        SetTint(Buildings, FLinearColor(0.66f, 0.48f, 0.29f));
        SetTint(Roofs, FLinearColor(0.35f, 0.12f, 0.085f));
    }

    // The starter island is a broad walkable clearing surrounded by water.
    AddInstance(IslandGround, FVector(0, 0, -100), FRotator::ZeroRotator,
        FVector(32.0f, 32.0f, 1.0f));
    AddInstance(Ocean, FVector(0, 0, -145), FRotator::ZeroRotator,
        FVector(90.0f, 90.0f, 1.0f));

    // Low hills frame the playable clearing without blocking the spawn area.
    AddInstance(Rocks, FVector(-1050, 650, -35), FRotator::ZeroRotator,
        FVector(8.0f, 6.0f, 2.2f));
    AddInstance(Rocks, FVector(1120, 720, -42), FRotator(0, 24, 0),
        FVector(7.0f, 5.0f, 2.8f));
    AddInstance(Rocks, FVector(980, -820, -45), FRotator(0, -18, 0),
        FVector(9.0f, 6.0f, 2.4f));
    AddInstance(Rocks, FVector(-1120, -760, -40), FRotator::ZeroRotator,
        FVector(7.0f, 8.0f, 2.0f));

    // Tree clusters use instancing to keep draw-call count low on Android.
    const FVector TreeLocations[] = {
        FVector(-900, 100, -20), FVector(-760, 820, -20),
        FVector(-350, 1120, -20), FVector(300, 1120, -20),
        FVector(850, 850, -20), FVector(1080, 250, -20),
        FVector(1100, -300, -20), FVector(760, -980, -20),
        FVector(250, -1120, -20), FVector(-420, -1040, -20),
        FVector(-980, -420, -20), FVector(-1180, 150, -20)
    };

    for (int32 Index = 0; Index < UE_ARRAY_COUNT(TreeLocations); ++Index)
    {
        const FVector Location = TreeLocations[Index];
        const float Height = 2.2f + static_cast<float>(Index % 4) * 0.22f;
        AddInstance(TreeTrunks, Location + FVector(0, 0, 95),
            FRotator::ZeroRotator, FVector(0.28f, 0.28f, Height));
        AddInstance(TreeCanopies, Location + FVector(0, 0, 280 + Index % 3 * 18),
            FRotator::ZeroRotator, FVector(1.45f, 1.35f, 1.55f));
    }

    // A small inn-like landmark gives the first test area a recognizable hub.
    AddInstance(Buildings, FVector(180, 80, 5), FRotator::ZeroRotator,
        FVector(3.2f, 2.5f, 2.0f));
    AddInstance(Roofs, FVector(180, 80, 235), FRotator(0, 0, 0),
        FVector(3.9f, 3.1f, 1.55f));
}

void ANOVARAHavensteadEnvironment::AddInstance(
    UInstancedStaticMeshComponent* Component,
    const FVector& Location,
    const FRotator& Rotation,
    const FVector& Scale) const
{
    if (!Component || !Component->GetStaticMesh())
    {
        return;
    }

    Component->AddInstance(FTransform(Rotation, Location, Scale));
}
