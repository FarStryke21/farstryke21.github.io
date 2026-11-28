---
title: "Mobile Planning Platform for Inspection"
collection: projects
order: 2
featured: true
toc: true
excerpt: "An autonomous mobile platform for factory inspection, using adaptive Monte Carlo localization and visual servoing to reach places fixed machinery cannot."
image: /images/projects/SLAM/icon.gif
tags:
  - SLAM
  - Planning
  - Computer Vision
  - Simulation
  - Inspection
---

<div class="btn-row">
  <a href="https://github.com/FarStryke21/MobileRobot_Sandbox" class="btn btn--primary" target="_blank" rel="noopener">
    <i class="fab fa-github" aria-hidden="true"></i> GitHub
  </a>
</div>

Factory inspection is usually done either by hand or by machinery bolted to one
spot. Both limit how often you can inspect and how much of the plant you can
reach: fixed sensors only ever see their own station, and manual rounds are
limited by how many people you can send into places that are awkward or unsafe.
A robot that drives itself removes both limits. It can inspect on whatever
schedule you like, and go where sending a person is a bad idea.

## Mapping and localization

The platform runs on ROS 2. It builds a map of the floor with SLAM Toolbox, plans
and drives with Navigation2, and localizes against the map with adaptive Monte
Carlo localization (AMCL), tracking a particle cloud over possible poses and
reweighting it against LiDAR readings as it moves. The adaptive part earns its
place on a factory floor: the particle count grows when the robot is uncertain,
after a featureless corridor for example, and shrinks once the pose has
converged, which keeps it tractable where pallets and vehicles move between
runs.

The robot carries a LiDAR and a depth camera. I tested it in a mock factory
built in Gazebo, running routine inspection circuits.

<div class="figure--split">
  <figure class="figure">
    <img src="/images/projects/SLAM/gazebo_base.png"
         alt="Gazebo scene of a small wheeled robot among traffic cones, barrels, tables and boxes on a grey floor.">
    <figcaption class="figure__caption">The mock factory floor in Gazebo, with obstacles scattered around the robot.</figcaption>
  </figure>
  <figure class="figure">
    <img src="/images/projects/SLAM/base_rviz.png"
         alt="RViz top-down view of the robot footprint with red LiDAR returns from nearby obstacles and a grey depth-camera frustum ahead of it.">
    <figcaption class="figure__caption">The same scene as the robot sees it in RViz: LiDAR returns (red) and the depth camera's field of view.</figcaption>
  </figure>
</div>

<figure class="figure">
  <video controls playsinline preload="metadata"
         aria-label="RViz recording of the robot localizing with AMCL and driving an inspection circuit across the mapped floor.">
    <source src="/images/projects/SLAM/rviz_run.mp4" type="video/mp4">
    Your browser does not support the video tag.
  </video>
  <figcaption class="figure__caption">An inspection run under AMCL, seen in RViz.</figcaption>
</figure>

## Survey routine and visual servoing

On top of navigation, I wrote a map survey routine that uses AMCL to run
inspection rounds through the structured environment.

Navigation gets the robot to roughly the right place, but inspection needs the
camera pointed accurately at the thing being inspected. For that last gap I
implemented a visual servo-based object tracking routine, which drives the
camera from what it sees rather than from the map.
