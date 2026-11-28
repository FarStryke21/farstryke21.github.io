---
title: "Template: A Technical Post"
date: 2026-01-01
excerpt: "One or two sentences. Shown on /writing/, the homepage strip, and link previews."
tags:
  - Robot Learning
  - Template
math: true            # loads KaTeX on this page only; omit if there are no equations
---

<!--
  Copy this file to _posts/YYYY-MM-DD-your-slug.md to publish it. It will live
  at /writing/your-slug/. Files in _drafts/ only build with `--drafts`.
-->

Open with the problem in plain terms: what you were trying to do, and why the
obvious approach was not enough.

## Setup

Body text uses normal Markdown. Inline math such as $\pi_\theta(a \mid s)$ or
$$\mathbb{E}[R]$$ renders through KaTeX.

<div class="callout" markdown="1">
**Note.** Use a callout for an aside, a caveat, or the one-line takeaway a
skimming reader should not miss.
</div>

## Method

Display equations go on their own lines:

$$
\nabla_\theta J(\theta) = \mathbb{E}_{\tau \sim \pi_\theta}\left[\sum_{t=0}^{T} \nabla_\theta \log \pi_\theta(a_t \mid s_t)\, \hat{A}_t\right]
$$

Code blocks are fenced with a language for highlighting:

```python
import numpy as np

def discounted_returns(rewards, gamma=0.99):
    """Reward-to-go for a single episode."""
    out = np.zeros_like(rewards, dtype=float)
    running = 0.0
    for t in reversed(range(len(rewards))):
        running = rewards[t] + gamma * running
        out[t] = running
    return out
```

## Figures

<figure class="figure">
  <img src="/images/writing/ur-ros-setup.jpg" alt="Describe the image">
  <figcaption class="figure__caption">Captions sit under the image.</figcaption>
</figure>

## Takeaways

Close with what worked, what did not, and what you would try next.
