---
title: "Pose Estimation through Stable Diffusion"
collection: projects
order: 4
toc: true
excerpt: "Using Stable Diffusion features for 6-DoF pose estimation of occluded objects, where traditional feature extractors lose the depth cues they depend on."
image: /images/projects/SD_PoseEstimation/icon.png
tags:
  - Computer Vision
  - Deep Learning
---

<div class="btn-row">
  <a href="/files/16825_ProjectReport.pdf" class="btn btn--primary">
    <i class="fas fa-file-alt" aria-hidden="true"></i> Report (PDF)
  </a>
  <a href="/files/learning_3dv.pdf" class="btn">
    <i class="fas fa-file-alt" aria-hidden="true"></i> Poster (PDF)
  </a>
</div>

Pose estimation recovers where an object is and how it is oriented from an
image. It works well until the object is partly hidden or sitting in clutter. At
that point the local features classical extractors depend on are either occluded
or ambiguous, and the depth cues they encode go with them.

Diffusion models learn representations that carry a great deal of structure
about objects and scenes, as a side effect of learning to generate them. This
project, for CMU 16-825 (Learning for 3D Vision), asked whether those internal
features survive occlusion better than purpose-built descriptors.

## Approach

Training and evaluation used LINEMOD, a benchmark chosen for exactly the
conditions that break feature matching: occluded, texture-less objects in
cluttered scenes. Template views of each object are rendered from viewpoints
sampled around it, giving supervision across poses and viewing conditions the
dataset itself underrepresents.

<figure class="figure">
  <img src="/images/projects/SD_PoseEstimation/templates.png"
       alt="A pink cat model at the center of a hemisphere, with camera icons placed on the hemisphere's surface pointing at it.">
  <figcaption class="figure__caption">Template views are rendered from cameras placed on a hemisphere around each object.</figcaption>
</figure>

The model is trained with an InfoNCE contrastive loss. The choice matters here:
pose estimation lives or dies on separating features from nearby viewpoints,
which look almost identical, and a contrastive objective pushes exactly those
near-neighbors apart in the embedding.

<figure class="figure">
  <img src="/images/projects/SD_PoseEstimation/training.png"
       alt="Pipeline diagram: an input query image feeds a trainable aggregation network on top of a frozen Stable Diffusion model, producing a final pose overlay compared against the ground-truth mask.">
  <figcaption class="figure__caption">Training pipeline: Stable Diffusion's weights stay frozen, and only the aggregation network on top of its features is trained.</figcaption>
</figure>

## Results

Against traditional feature extraction, the diffusion-based approach improves
both accuracy and error rates, on seen and unseen objects alike. It holds up in
clear views and under moderate occlusion.

<figure class="figure">
  <img src="/images/projects/SD_PoseEstimation/results.png"
       alt="Three rows of results, each with the cluttered query image, the matched template, a green feature-match mask, and the estimated pose overlaid on the query: a cat from an elevated pose, a cat from the front, and an occluded cat seen from the back that is matched to the wrong object.">
  <figcaption class="figure__caption">Three queries. The first two (elevated and front views) are matched correctly; in the third, a heavily occluded cat seen from behind, the template retrieved is the wrong object.</figcaption>
</figure>

Heavy occlusion still breaks it, and it breaks in an informative way.

<div class="callout" markdown="1">
**Failure mode.** Under heavy occlusion the model misassigns the object class
first, then produces a pose that is wrong because it is answering the wrong
question. The recognition step has to degrade gracefully under occlusion before
the pose estimate on top of it can.
</div>
