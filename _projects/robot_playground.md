---
title: "Robot Sandbox"
collection: projects
order: 15
excerpt: "Starter code for students new to robotics — manipulators and ground vehicles, each with kinematics, control, and a simulation environment ready to run."
image: /images/projects/robot_playground/cover.jpg
tags:
  - Robotics
  - Controls
  - Planning
  - Simulation
---

<div class="btn-row">
  <a href="https://github.com/FarStryke21/arm_ws" class="btn btn--primary" target="_blank" rel="noopener">
    <i class="fab fa-github" aria-hidden="true"></i> Manipulator
  </a>
  <a href="https://github.com/FarStryke21/MobileRobot_Sandbox" class="btn" target="_blank" rel="noopener">
    <i class="fab fa-github" aria-hidden="true"></i> Ground vehicle
  </a>
</div>

The hard part of starting in robotics is rarely the robotics. It is the weeks
spent getting a simulator, a robot description and a control loop to talk to
each other before you can test the one idea you actually wanted to try.

<figure class="figure">
  <img src="/images/projects/robot_playground/cover.jpg"
       alt="Isometric illustration of a dark simulation platform with a robot arm in one corner and a small wheeled robot following a curved path among box obstacles.">
  <figcaption class="figure__caption">Two sandboxes, one idea: a manipulator and a ground vehicle, each ready to run in simulation.</figcaption>
</figure>

<div class="callout" markdown="1">
**Design goal.** Remove the ROS and simulator boilerplate. Each repository is a
working setup (kinematics, a control loop, and a simulation environment that
runs) for students to modify rather than assemble.
</div>

## Manipulators

Forward and inverse kinematics, joint- and task-space control, and a simulated
arm to run them against. The starting point for anyone whose first question is
how a commanded pose becomes joint angles.

## Ground vehicles

A wheeled platform with navigation, obstacle avoidance and the basic autonomy
stack wired up. It is also the base for my
[mobile inspection platform](/projects/6_SLAM/), so it is a real starting point
rather than a toy.

Quadruped and drone sandboxes, gait generation and balance control for the
first and flight control and stabilization for the second, are the ones I would
like to add next.
