#include "NOVARAHavensteadBlockout.h"

#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "UObject/ConstructorHelpers.h"

ANOVARAHavensteadBlockout::ANOVARAHavensteadBlockout()
{
    PrimaryActorTick.bCanEverTick = false;
    SceneRoot = CreateDefaultSubobject<USceneComponent>(TEXT("SceneRoot"));
    SetRootComponent(SceneRoot);

    static ConstructorHelpers::FObjectFinder<UStaticMesh> CubeAsset(TEXT("/Engine/BasicShapes/Cube.Cube"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> CylinderAsset(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> SphereAsset(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
    static ConstructorHelpers::FObjectFinder<UStaticMesh> PlaneAsset(TEXT("/Engine/BasicShapes/Plane.Plane"));

    if (CubeAsset.Succeeded()) CubeMesh = CubeMesh;
    if (CylinderAsset.Succeeded()) CylinderMesh = CylinderMesh;
    if (SphereAsset.Succeeded()) SphereMesh = SphereMesh;
    if (PlaneAsset.Succeeded()) PlaneMesh = PlaneMesh;
}

void ANOVARAHavensteadBlockout::BeginPlay()
{
    Super::BeginPlay();

    if (!CubeMesh || !CylinderMesh || !SphereMesh || !PlaneMesh)
    {
        UE_LOG(LogTemp, Warning, TEXT("NOVARA Havenstead blockout: basic engine meshes unavailable."));
        return;
    }

    const FVector Origin = GetActorLocation();

    // Broad, low-cost island platform and a surrounding visual water plane.
    SpawnPrimitive(PlaneMesh, Origin + FVector(0, 0, -70), FVector(55, 55, 1));
    SpawnPrimitive(CubeMesh, Origin + FVector(0, 0, -15), FVector(32, 32, 1.2f));

    // Central village square and two readable paths.
    SpawnPrimitive(CubeMesh, Origin + FVector(0, 0, 50), FVector(8, 7, 0.12f));
    SpawnPrimitive(CubeMesh, Origin + FVector(0, -650, 42), FVector(2.2f, 9, 0.08f));
    SpawnPrimitive(CubeMesh, Origin + FVector(600, 0, 42), FVector(8, 1.8f, 0.08f));

    // Cabin: floor, walls and a simple pitched-roof silhouette.
    SpawnPrimitive(CubeMesh, Origin + FVector(0, 520, 100), FVector(4.8f, 4.2f, 0.18f));
    SpawnPrimitive(CubeMesh, Origin + FVector(-190, 520, 250), FVector(0.25f, 4.2f, 2.8f));
    SpawnPrimitive(CubeMesh, Origin + FVector(190, 520, 250), FVector(0.25f, 4.2f, 2.8f));
    SpawnPrimitive(CubeMesh, Origin + FVector(0, 720, 250), FVector(4.0f, 0.25f, 2.8f));
    SpawnPrimitive(CubeMesh, Origin + FVector(0, 520, 430), FVector(5.2f, 4.8f, 0.18f), FRotator(0, 0, 28));
    SpawnPrimitive(CubeMesh, Origin + FVector(0, 520, 430), FVector(5.2f, 4.8f, 0.18f), FRotator(0, 0, -28));

    // Tree grove around the perimeter; simple primitives keep the first pass cheap.
    const FVector TreeLocations[] = {
        FVector(-1050, -850, 0), FVector(-800, 950, 0), FVector(1050, 850, 0),
        FVector(1200, -650, 0), FVector(-1350, 100, 0), FVector(650, 1250, 0),
        FVector(-500, -1350, 0), FVector(1450, 250, 0), FVector(250, 1450, 0)
    };
    for (const FVector& Tree : TreeLocations)
    {
        SpawnPrimitive(CylinderMesh, Origin + Tree + FVector(0, 0, 145),
            FVector(0.32f, 0.32f, 1.45f));
        SpawnPrimitive(SphereMesh, Origin + Tree + FVector(0, 0, 390),
            FVector(1.35f, 1.35f, 1.7f));
    }

    // Rocks mark the shore and help establish scale.
    const FVector RockLocations[] = {
        FVector(-1450, -1100, 65), FVector(1450, 1050, 65),
        FVector(1350, -1250, 65), FVector(-1250, 1350, 65)
    };
    for (const FVector& Rock : RockLocations)
    {
        SpawnPrimitive(SphereMesh, Origin + Rock, FVector(1.8f, 1.25f, 0.9f),
            FRotator(12, 25, 18));
    }
}

void ANOVARAHavensteadBlockout::SpawnPrimitive(UStaticMesh* Mesh,
    const FVector& Location, const FVector& Scale, const FRotator& Rotation)
{
    if (!Mesh || !GetWorld())
    {
        return;
    }

    FActorSpawnParameters Params;
    Params.Owner = this;
    Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;

    AStaticMeshActor* MeshActor = GetWorld()->SpawnActor<AStaticMeshActor>(
        Location, Rotation, Params);
    if (!MeshActor)
    {
        return;
    }

    MeshActor->SetActorScale3D(Scale);
    MeshActor->GetStaticMeshComponent()->SetStaticMesh(Mesh);
    MeshActor->GetStaticMeshComponent()->SetMobility(EComponentMobility::Static);
    MeshActor->GetStaticMeshComponent()->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
    MeshActor->GetStaticMeshComponent()->SetGenerateOverlapEvents(false);
}
