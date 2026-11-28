---
title: "Visual Odometry for Autonomous Navigation"
collection: projects
order: 8
toc: true
excerpt: "A head-to-head comparison of geometry-based visual odometry against an end-to-end CNN+RNN model for trajectory estimation in GPS-denied environments."
image: /images/projects/VisualOdom/cover.jpg
tags:
  - Computer Vision
  - Deep Learning
  - SLAM
---

<div class="btn-row">
  <a href="https://github.com/FarStryke21/DeepVO" class="btn btn--primary" target="_blank" rel="noopener">
    <i class="fab fa-github" aria-hidden="true"></i> GitHub
  </a>
  <a href="/files/Visual_Odometry.pdf" class="btn">
    <i class="fas fa-file-alt" aria-hidden="true"></i> Report (PDF)
  </a>
</div>

A robot that does not know where it is cannot navigate, track motion or avoid
anything reliably. GPS fails indoors and in cities, inertial systems drift, and
wheel odometry believes the wheels. Visual odometry estimates motion from the
camera a robot is likely carrying anyway.

There are two ways to do it, and this project implemented both to compare them
directly rather than argue from first principles.

## Geometry

The classical route extracts and matches features between frames and solves for
the motion that explains the correspondences. It works well and needs no
training data, but errors compound: each estimate is relative to the last, so
drift accumulates along the trajectory with nothing to correct it.

Depth came from stereo block matching, and from its semi-global variant, which
enforces consistency along multiple paths through the image rather than
optimizing each scanline alone.

<div class="figure--split">
  <figure class="figure">
    <img src="/images/projects/VisualOdom/stereobm.png"
         alt="Disparity map of a KITTI street scene from stereo block matching: speckled and noisy, with many missing regions.">
    <figcaption class="figure__caption">Stereo block matching: sparse and noisy.</figcaption>
  </figure>
  <figure class="figure">
    <img src="/images/projects/VisualOdom/stereosgbm.png"
         alt="Disparity map of the same scene from semi-global block matching: smooth and dense, with the road surface clearly graded by depth.">
    <figcaption class="figure__caption">Semi-global block matching: denser and better behaved in low-texture regions.</figcaption>
  </figure>
</div>

## Learning

The alternative skips geometry altogether: a pretrained FlowNet CNN extracts
motion features between consecutive frames, and an RNN carries state across the
sequence to predict the trajectory directly. No camera calibration, no feature
engineering and no explicit motion model; the network infers pose from pixels.

<figure class="figure">
  <img src="/images/projects/VisualOdom/architecture.png"
       alt="Architecture diagram: pairs of stacked video frames pass through a nine-layer convolutional network, then two LSTM layers, outputting a pose per time step.">
  <figcaption class="figure__caption">Stacked consecutive frames go through a FlowNet-style CNN into a two-layer LSTM that outputs a pose at each step.</figcaption>
</figure>

## Results

Both were evaluated on KITTI, training on seven sequences and testing on five.

<div class="figure--split">
  <figure class="figure">
    <img src="/images/projects/VisualOdom/05_rpy.png"
         alt="Three stacked plots of roll, pitch and yaw over a KITTI sequence, comparing the estimate in blue against ground truth in red; yaw tracks closely, roll and pitch less so.">
    <figcaption class="figure__caption">Roll, pitch and yaw against ground truth on KITTI sequence 05.</figcaption>
  </figure>
  <figure class="figure">
    <img src="/images/projects/VisualOdom/05_path_3D.png"
         alt="3D plot of the estimated trajectory in blue against the ground-truth trajectory in red for KITTI sequence 05, with the start point marked.">
    <figcaption class="figure__caption">The estimated trajectory against ground truth on the same sequence.</figcaption>
  </figure>
</div>

<div class="callout" markdown="1">
**Finding.** The two approaches performed comparably on KITTI, which is the
interesting result given how differently they get there. The geometric method
needs calibration and careful engineering, but generalizes anywhere. The learned
model needs neither, but inherits whatever KITTI's driving sequences taught it
and has no principled reason to hold outside that distribution. Parity on this
benchmark says the learned approach is viable, not that it is preferable.
</div>
