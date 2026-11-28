---
title: "Volume Rendering and Neural Radiance Fields"
collection: projects
order: 6
toc: true
excerpt: "A differentiable volume renderer and neural radiance fields implemented end to end, optimizing 3D scene representations from 2D image supervision."
image: /images/projects/volume_rendering/volume_rendering.gif
tags:
  - Computer Vision
  - Deep Learning
---

<div class="btn-row">
  <a href="https://github.com/FarStryke21/LearningFor3D_16825/tree/main/assignment3" class="btn btn--primary" target="_blank" rel="noopener">
    <i class="fab fa-github" aria-hidden="true"></i> GitHub
  </a>
</div>

Neural rendering inverts the usual graphics pipeline: instead of rendering a
known scene into an image, it starts with images and recovers the scene. What
makes this possible is a renderer that is differentiable end to end. If you can
backpropagate through rendering, you can optimize a 3D representation directly
against 2D photographs.

Built from scratch in PyTorch, this project works through that idea in five
steps, each a different way of representing geometry.

## Differentiable volume rendering

The renderer follows the emission-absorption model: sample points along each
camera ray, query density and color at each one, and composite them with alpha
blending. Because every operation is differentiable, gradients flow from a pixel
back to whatever produced it.

The first test is deliberately small: a box defined by a signed distance
function, with only its center and size free. Optimizing those parameters
against ground-truth images verifies the gradients are correct before any
neural network is involved.

<figure class="figure">
  <img src="/images/projects/volume_rendering/basicImplicit.gif"
       alt="Animated render of a softly glowing, rainbow-colored box rotating on a black background.">
  <figcaption class="figure__caption">The box SDF after optimizing its center and size against ground-truth views.</figcaption>
</figure>

## Neural radiance fields

Replacing the hand-written SDF with a network gives NeRF: a fully connected
model mapping 3D position and viewing direction to density and color, trained
on posed images through the same renderer. Feeding in the viewing direction is
what lets the model represent view-dependent effects like specular highlights,
which a position-only field cannot.

<div class="figure--split">
  <figure class="figure">
    <img src="/images/projects/volume_rendering/part_3_100.gif"
         alt="Animated novel-view orbit of a yellow toy bulldozer reconstructed by a NeRF.">
    <figcaption class="figure__caption">Novel views of the Lego bulldozer from a trained NeRF.</figcaption>
  </figure>
  <figure class="figure">
    <img src="/images/projects/volume_rendering/part_4_materials_140.gif"
         alt="Animated novel-view orbit of a grid of small spheres with different metallic and glossy materials, reconstructed by a view-dependent NeRF.">
    <figcaption class="figure__caption">The materials scene with view-dependent NeRF: reflections and highlights shift as the camera moves.</figcaption>
  </figure>
</div>

## Sphere tracing

Volume rendering integrates along the whole ray. For a surface defined by an
SDF there is a cheaper option: the distance value says how far you can safely
march without passing through geometry, so the ray takes large steps in open
space and slows down only near the surface.

<figure class="figure">
  <img src="/images/projects/volume_rendering/part_5.gif"
       alt="Animated render of a torus shaded with normal-map colors, rotating on a black background.">
  <figcaption class="figure__caption">A torus SDF rendered by sphere tracing.</figcaption>
</figure>

## Neural SDF

The same substitution as before, applied to surfaces: a network learns the
signed distance field from a point cloud, trained with an L1 loss and an Eikonal
regularizer. That regularizer does real work. Without it, the network learns a
function whose zero level set has the right shape but whose gradients are not
unit length, which is no longer a valid distance field and breaks the sphere
tracer that consumes it.

<figure class="figure">
  <img src="/images/projects/volume_rendering/part_6.gif"
       alt="Animated render of a lavender Stanford bunny surface recovered as a neural SDF.">
  <figcaption class="figure__caption">The Stanford bunny learned as a neural SDF from a point cloud.</figcaption>
</figure>

## VolSDF

The two halves join here. Volume rendering trains well from images but produces
fuzzy geometry; SDFs give clean surfaces but need 3D supervision. VolSDF
converts a signed distance into a volume density, so a surface representation
can be trained through a volume renderer: clean geometry from image supervision
alone.

<figure class="figure">
  <img src="/images/projects/volume_rendering/SDF.gif"
       alt="Animated render of the Lego bulldozer geometry recovered by VolSDF, shaded in flat lavender.">
  <figcaption class="figure__caption">Lego bulldozer geometry recovered by VolSDF from images alone.</figcaption>
</figure>

<div class="callout" markdown="1">
**The trade-off.** A NeRF density field trains easily from images but leaves
geometry soft and ill-defined. A neural SDF gives a crisp surface you can sphere
trace, but needs 3D supervision. VolSDF gets the best of both by deriving density
from the SDF, so a well-defined surface is learned through the volume renderer.
</div>

Coursework for 16-825, Learning for 3D Vision. Implementations follow the
original NeRF and VolSDF papers.
