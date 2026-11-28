---
title: "Panel Gap Identification for Automobiles"
collection: projects
order: 3
featured: true
toc: true
excerpt: "Automated metrology of automotive panel gaps built entirely from classical computer vision — no machine learning anywhere in the pipeline."
image: /images/projects/PanelGap_CV/icon.png
tags:
  - Computer Vision
  - Inspection
  - Embedded Systems
---

<div class="btn-row">
  <a href="https://github.com/FarStryke21/Panel_Gap_Detection" class="btn btn--primary" target="_blank" rel="noopener">
    <i class="fab fa-github" aria-hidden="true"></i> GitHub
  </a>
</div>

The gaps between a car's body panels are a quality signal. Too wide, and they
add drag, whistle at speed, and let in water and grit; uneven, and they read as
poor build quality before a customer has opened a door. Measuring them is still
largely a manual job with feeler gauges.

<figure class="figure">
  <img src="/images/projects/PanelGap_CV/Contours.png"
       alt="Close-up of a white car's front fender and door with the panel seams traced as magenta contour lines.">
  <figcaption class="figure__caption">Panel seams recovered as contours (magenta) on a car's fender and door.</figcaption>
</figure>

The goal was a tool that measures those gaps from a camera instead, built for
CMU 24-678 (Computer Vision for Engineers). The self-imposed constraint was to
use classical computer vision only, with no machine learning anywhere in the
pipeline.

<div class="callout" markdown="1">
**Why classical.** Every measurement traces back to a threshold and a contour
rather than to a set of weights, so when the tool flags a gap you can see
exactly why. The cost is discrimination: a learned segmenter would separate
seams from look-alikes more reliably, at the price of that transparency.
</div>

## Approach

Images of the vehicle exterior go through global thresholding and contour
detection to isolate the gap edges, with masking to suppress everything that is
not a panel seam. Structure from motion across multiple views recovers the
geometry, and the gap coordinates are logged into a point cloud so measurements
can be taken in 3D rather than in pixels.

## Results

The system measures gap widths along each seam and compares them against
expected values, color-mapping the variation so a whole panel can be read at a
glance. Tolerances are configurable, and gaps outside them are flagged as
defective.

<div class="figure--split">
  <figure class="figure">
    <img src="/images/projects/PanelGap_CV/measurements.jpg"
         alt="A curved panel seam on a white car with gap-width readings annotated in purple at points along it.">
    <figcaption class="figure__caption">Gap widths measured at points along a seam.</figcaption>
  </figure>
  <figure class="figure">
    <img src="/images/projects/PanelGap_CV/panel_detect.png"
         alt="The same seam overlaid with a green-to-red gradient showing how far each point deviates from the expected gap width.">
    <figcaption class="figure__caption">The same seam color-mapped by deviation from the expected width: green within tolerance, red outside it.</figcaption>
  </figure>
</div>

<figure class="figure">
  <video controls playsinline preload="metadata"
         aria-label="Split-screen demo: a person kneels beside a white car holding a phone up to the door seam, while the phone's view shows the seam traced in green and red in real time.">
    <source src="/images/projects/PanelGap_CV/Demo.mp4" type="video/mp4">
    Your browser does not support the video tag.
  </video>
  <figcaption class="figure__caption">The mobile version measuring a door seam in real time.</figcaption>
</figure>

The clearest limitation is discrimination: the pipeline finds gap-shaped
features, and anything else gap-shaped, such as a trim line or a shadow, has to
be excluded by hand. Separating those automatically, and improving the depth
mapping behind the point cloud, are the obvious next steps.
