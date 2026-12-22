# PeerSplat: Decentralized Multi-Robot Gaussian Splatting SLAM via Rendering-Space Distillation and Unknown-Pose Alignment

**Nillan Nimal<sup>1*</sup>, Ishaan Mehta<sup>1*</sup>, Mahboubeh Asadi<sup>1*</sup>, Christopher Kolios<sup>1</sup>, Wenbin Li<sup>2</sup>, Kourosh Zareinia<sup>1</sup>, Sajad Saeedi<sup>3</sup>**

<sup>1</sup>Toronto Metropolitan University · <sup>2</sup>University of Bath · <sup>3</sup>University College London · <sup>*</sup>Equal contribution

**[Project page](https://chriskolios.github.io/PeerSplat/)** · **Paper** (coming soon) · **Code** (coming soon)

![PeerSplat overview](https://chriskolios.github.io/PeerSplat/fig_overview.png)

PeerSplat is a decentralized SLAM system for teams of RGB-D robots. The robots start from
unknown relative poses and communicate only peer to peer.

- **Tracking and mapping.** Each robot tracks its camera with depth-based G-ICP and builds its
  own Gaussian map, in its own frame.
- **Alignment.** Two robots exchange bird's-eye-view summaries of their Gaussian maps and
  estimate the transform between their frames from them.
- **Pose refinement.** A decentralized pose graph and a distributed dense bundle adjustment keep
  the trajectories consistent.
- **Map distillation.** Each robot sends its peer the Gaussians and anchor poses needed to render
  its viewpoints. Every robot then trains its own map of the combined area on its own frames and
  on those renders.

The [project page](https://chriskolios.github.io/PeerSplat/) has an interactive 3D view of two
robots' maps before and after alignment and distillation, the bird's-eye-view alignment, and
rendered views from the peer's viewpoints.
