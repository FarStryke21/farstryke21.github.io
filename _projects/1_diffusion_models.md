---
title: "Building a Diffusion Model"
collection: projects
order: 7
toc: true
excerpt: "Building diffusion models for 3D vision — from the forward and reverse Markov processes through to text-conditioned 3D object generation."
image: /images/projects/diffusion_models/diffusion_models.gif
tags:
  - Computer Vision
  - Deep Learning
---

<div class="btn-row">
  <a href="https://github.com/FarStryke21/LearningFor3D_16825/tree/main/assignment4" class="btn btn--primary" target="_blank" rel="noopener">
    <i class="fab fa-github" aria-hidden="true"></i> GitHub
  </a>
</div>

A diffusion model learns to generate by learning to undo destruction. The
forward process is fixed and needs no learning: add Gaussian noise to a sample,
step by step, until nothing is left. The reverse process is the model. It
predicts what was removed at each step, and running it from pure noise produces
a new sample.

This project builds that machinery and then pushes it into three dimensions,
generating 3D objects rather than images from text prompts.

## From 2D generation to 3D objects

The hard part of going 3D is supervision. No dataset of 3D objects is large
enough to train a diffusion model the way image models are trained. The way
around it is to keep the diffusion model in 2D, where the data is, and put the
3D representation behind it: optimize a neural radiance field so that its
renderings look right to a pretrained image diffusion model, from every angle
it is asked about.

<div class="callout" markdown="1">
**Score Distillation Sampling (SDS).** Render the NeRF from a random camera, add
noise to the rendering, and ask the frozen 2D diffusion model to predict that
noise given the text prompt. The gap between its prediction and the noise that
was actually added is a gradient pointing toward "more like the prompt", and it
is backpropagated through the renderer into the NeRF's weights. The 3D structure
is never supervised directly. It emerges because the only way to satisfy a 2D
critic from every viewpoint at once is to be consistent in three dimensions.
</div>

The same loss works on a plain image first, which makes a useful sanity check:
optimize pixels directly against the prompt, with and without SDS guidance.

<figure class="figure">
  <img src="/images/projects/diffusion_models/results.png"
       alt="Table of four prompts (a standing corgi dog, a dragon, a hamburger, a golden cocker retriever) with two images each: a flat brown texture without SDS guidance, and a recognizable image of the prompt with SDS guidance.">
  <figcaption class="figure__caption">SDS on 2D images. Without SDS guidance (middle) the optimized image stays a flat texture; with it (right) each prompt resolves into a recognizable object.</figcaption>
</figure>

## Results

Each prompt below was optimized into a NeRF, then rendered as an orbiting view.
The depth map is the one to watch: it shows whether real geometry was recovered,
or whether the model found a flat shortcut that only looks right from the
training viewpoints.

<div class="compare-grid" role="table" aria-label="Depth and RGB renders of three text-to-3D results">
  <div class="compare-grid__head" role="row">
    <span role="columnheader">Prompt</span>
    <span role="columnheader">Depth</span>
    <span role="columnheader">RGB</span>
  </div>

  <div class="compare-grid__row" role="row">
    <p class="compare-grid__label" role="rowheader">A standing corgi dog</p>
    <video role="cell" src="/images/projects/diffusion_models/nerf/a_standing_corgi_dog1/videos/depth_ep_100.mp4" controls playsinline muted loop preload="metadata" aria-label="Orbiting depth render of the corgi NeRF"></video>
    <video role="cell" src="/images/projects/diffusion_models/nerf/a_standing_corgi_dog1/videos/rgb_ep_100.mp4" controls playsinline muted loop preload="metadata" aria-label="Orbiting color render of the corgi NeRF"></video>
  </div>

  <div class="compare-grid__row" role="row">
    <p class="compare-grid__label" role="rowheader">Castle on a hill</p>
    <video role="cell" src="/images/projects/diffusion_models/nerf/castle_on_a_hill1/videos/depth_ep_100.mp4" controls playsinline muted loop preload="metadata" aria-label="Orbiting depth render of the castle NeRF"></video>
    <video role="cell" src="/images/projects/diffusion_models/nerf/castle_on_a_hill1/videos/rgb_ep_100.mp4" controls playsinline muted loop preload="metadata" aria-label="Orbiting color render of the castle NeRF"></video>
  </div>

  <div class="compare-grid__row" role="row">
    <p class="compare-grid__label" role="rowheader">Race car</p>
    <video role="cell" src="/images/projects/diffusion_models/nerf/race_car1/videos/depth_ep_100.mp4" controls playsinline muted loop preload="metadata" aria-label="Orbiting depth render of the race car NeRF"></video>
    <video role="cell" src="/images/projects/diffusion_models/nerf/race_car1/videos/rgb_ep_100.mp4" controls playsinline muted loop preload="metadata" aria-label="Orbiting color render of the race car NeRF"></video>
  </div>
</div>

## Where this sits

Several groups are attacking the same supervision problem from different
angles. RenderDiffusion puts an intermediate 3D representation inside each
denoising step, so a single model both generates and renders, trained from
monocular 2D data alone. Denoising Diffusion via Image-Based Rendering learns a
prior over IB-planes, a scene representation designed to scale to large scenes.
GSD swaps the representation again, diffusing over sets of Gaussian splats to
reconstruct an object from a single view.

None of them supervise 3D directly. They differ in what the 3D representation is
and where it sits in the pipeline.

Coursework for 16-825, Learning for 3D Vision.

## References

1. Anciukevičius, T., et al. *RenderDiffusion: Image Diffusion for 3D Reconstruction, Inpainting and Generation.* CVPR 2023. [arXiv:2211.09869](https://arxiv.org/abs/2211.09869){:target="_blank" rel="noopener"}
2. Henderson, P., et al. *Denoising Diffusion via Image-Based Rendering.* ICLR 2024. [arXiv:2402.03445](https://arxiv.org/abs/2402.03445){:target="_blank" rel="noopener"}
3. Mu, Y., et al. *GSD: View-Guided Gaussian Splatting Diffusion for 3D Reconstruction.* 2024. [arXiv:2407.04237](https://arxiv.org/abs/2407.04237){:target="_blank" rel="noopener"}
