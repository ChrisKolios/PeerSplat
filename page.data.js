/* page.data.js — the details of the page that change between drafts.
 * Anything left empty is simply not shown.
 */
(function () {
  var PS = window.PS = window.PS || {};
  PS.page = {
    /* each author: { name: "First Last", aff: [1], url: "" } */
    authors: [],
    /* each affiliation: "Institution", numbered from 1 in this order */
    affiliations: [],
    links: {
      paper: "",        /* e.g. https://arxiv.org/abs/<id> */
      paperNote: "coming soon",
      code: "",         /* public repository address */
      codeNote: "coming soon"
    },
    /* the BibTeX entry, as plain text */
    bibtex: "",
    acknowledgment: ""
  };

  /* Headline numbers and the payload comparison, as reported in the paper. */
  PS.results = {
    tiles: [
      { value: "0.15 cm", label: "mean trajectory error on Replica",
        note: "lowest among methods with unknown initial poses" },
      { value: "0.34 cm", label: "mean depth error on Replica",
        note: "lowest reported on the benchmark" },
      { value: "41.19 dB", label: "mean PSNR on Replica",
        note: "within 0.16 dB of the best centralized system" },
      { value: "13%", label: "of the payload of uploading keyframes",
        note: "184.5 MB against 1,406 MB on Replica Office-0" },
      { value: "2 to 6", label: "agents on 7-Scenes Chess",
        note: "shared-frame trajectory error decreases from 4.26 to 3.01 cm" }
    ],
    payload: {
      scenes: [
        { id: "office0", label: "Replica Office-0", rows: [
          { label: "Centralized training", sub: "keyframe images uploaded", mb: 1406, psnr: 43.70 },
          { label: "Parameter averaging", sub: "C-ADMM, Fisher-weighted", mb: 422.6, psnr: 39.36 },
          { label: "Parameter averaging", sub: "C-ADMM", mb: 248.2, psnr: 39.69 },
          { label: "Parameter averaging", sub: "C-ADMM, adaptive ρ", mb: 220.9, psnr: 41.14 },
          { label: "PeerSplat", sub: "rendering-space distillation", mb: 184.5, psnr: 43.25, ours: true } ] },
        { id: "chess", label: "7-Scenes Chess", rows: [
          { label: "Centralized training", sub: "keyframe images uploaded", mb: 583.0, psnr: 20.48 },
          { label: "Parameter averaging", sub: "C-ADMM, Fisher-weighted", mb: 155.0, psnr: 17.37 },
          { label: "Parameter averaging", sub: "C-ADMM", mb: 105.6, psnr: 17.32 },
          { label: "Parameter averaging", sub: "C-ADMM, adaptive ρ", mb: 90.4, psnr: 17.84 },
          { label: "PeerSplat", sub: "rendering-space distillation", mb: 55.3, psnr: 19.85, ours: true } ] },
        { id: "fire", label: "7-Scenes Fire", rows: [
          { label: "Centralized training", sub: "keyframe images uploaded", mb: 650.6, psnr: 21.37 },
          { label: "Parameter averaging", sub: "C-ADMM, Fisher-weighted", mb: 151.3, psnr: 17.83 },
          { label: "Parameter averaging", sub: "C-ADMM", mb: 106.4, psnr: 18.09 },
          { label: "Parameter averaging", sub: "C-ADMM, adaptive ρ", mb: 94.5, psnr: 18.38 },
          { label: "PeerSplat", sub: "rendering-space distillation", mb: 63.0, psnr: 20.86, ours: true } ] }
      ]
    },
    /* share of the bytes exchanged on Replica Office-0, by stage of the pipeline */
    link: [
      { label: "Place descriptors", what: "one keyframe descriptor per submap", pct: 0.2 },
      { label: "Alignment", what: "bird’s-eye-view summaries and depth samples", pct: 7.5 },
      { label: "Pose refinement", what: "keyframe depth, shared poses and reduced systems", pct: 18.0 },
      { label: "Map distillation", what: "teacher Gaussians and anchor poses", pct: 74.3 }
    ]
  };
})();
