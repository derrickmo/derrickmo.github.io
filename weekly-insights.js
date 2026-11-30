// weekly-insights.js — single source of truth for the Weekly Insights feed.
// Newest entry first. The Sunday Cowork digest task prepends ONE object here;
// no other code needs to change to publish a new week.
//
// Entry shape (every field required unless noted):
//   {
//     date: "YYYY-MM-DD",                         // ISO date, used for sort + anchor id
//     range: "Month D to Month D, YYYY",          // human range
//     tldr: [ "string", ... ],                    // bullet points (no source needed)
//     sections: [                                 // exactly three: Academic research,
//       {                                         //   Industry practices, New frameworks
//         header: "// ACADEMIC RESEARCH",
//         intro: "one plain-language sentence",   // no source
//         items: [ {
//           title: "short lead",                  // optional
//           whatsNew: "what changed",
//           howItWorks: "the mechanism, jargon glossed",
//           impact: "implementation / why it matters",
//           source: { label: "string", url: "https://..." }  // PRIMARY artifact
//         } ]
//       }
//     ],
//     watching: [ { text: "string", source: { label, url } } ]  // optional
//   }
//
// Sourcing rule: every item.source.url must point to a primary artifact
// (official blog/release notes, arXiv, GitHub PR, model card, lab report),
// not a secondary aggregator. Keep this file bounded to the most recent ~12
// weeks; older entries live as dated archives in _private/digests/.

window.WEEKLY_INSIGHTS = [
  {
    date: "2026-11-29",
    range: "November 23 to November 29, 2026",
    tldr: [
      "Watchlist: Opus 4.8 fast mode removal is still set for Nov 30, and Gemini 4 Argon still doubles to $4 and $20 per Mtok on Dec 1. vLLM shipped nothing after v0.34.0, which still pins FlashInfer 0.7.3 while FlashInfer 0.7.6 landed Nov 25. SGLang has sat on v0.5.23 for a month, so Mistral Large 4 there is still Docker-only; its HF repo got only a chat template and tokenizer update on Nov 24. Anthropic set Opus 4.5 retirement for Jan 22, 2027. The Gemini deep-research shutdown is still unconfirmed.",
      "Agent RL goes after expensive rollouts: CARE-OPD replays teacher completions from student-written prefixes for 59.5% on SWE-bench Verified with 45% less training time, and SPLICE gets signal from all-fail GRPO groups for +2.8 to 9.8 points.",
      "Audit your rewards: 74% of never-solved SWE-Gym tasks have tests that reject correct fixes, and single-database text-to-SQL rewards let through 54.1% of reward hacks until hidden counterfactual databases cut that to 1.9%.",
      "KV and kernels: AMD and vLLM show an NVMe KV pool within 1% of DRAM for agentic Kimi-K3 serving at lower five-year cost, and FlashInfer 0.7.6 needs cuDNN Frontend 1.33 and routes paged prefill to cuDNN by default on Blackwell and H100.",
      "Knowledge fine-tuning drops general benchmarks 28.1 points on average through shorter answers; replaying the base model's own answers cuts that to 2.4. ERNIE 5.5 Flash Preview (280B-A14B, Apache 2.0) got day-0 vLLM support through a plugin.",
    ],
    sections: [
      {
        header: "// POST-TRAINING AND RL",
        intro: "Cheaper on-policy distillation for long-horizon agents, signal from all-fail groups, and a forgetting fix for knowledge fine-tuning.",
        items: [
          {
            title: "CARE-OPD: replay teacher completions from student-written prefixes, 59.5% on SWE-bench Verified with 45% less training time",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Makes on-policy distillation for long-horizon agents cheaper by replaying stored trajectory prefixes instead of fresh environment rollouts per update. Vs async online OPD: 45% less end-to-end training time and 44% fewer environment actions; it also beats online OPD on Deep Research tasks.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Student-seeded coverage: a frozen student snapshot writes the first K turns (K uniform from 1 to K_max) and the teacher completes the rest; only teacher turns are replayed.",
                  "Confidence gating drops the lowest-confidence teacher turns from the gradient, and a judge that reuses the teacher's KV cache picks replay turns by later execution evidence, not position.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If agent OPD is bound by environment cost, replay teacher completions that start from student-written prefixes and pick turns by what later evidence supports. Experiments use the Qwen3.5 family.",
                ],
              },
            ],
            source: { label: "arXiv 2611.34756", url: "https://arxiv.org/abs/2611.34756" },
          },
          {
            title: "SPLICE: signal from all-fail GRPO groups by splicing short proposals into the learner's own failed trajectory, +2.8 to 9.8 points",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Instead of injecting full off-policy solutions, picks a splice point inside a failed trajectory, has a proposal model generate short options there, values each with current-policy continuations, and fits the policy to positive-value options weighted by return.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "Policies Qwen3-8B and Qwen3.5-9B, proposer Qwen3.5-122B-A10B. K=3 options per all-fail group, M=3 continuations per option, alpha=0.3, splice points every 4 agent turns.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Beats GRPO by 2.8 to 9.8 points on SWE-bench Verified and BrowseComp-Plus in all four settings, and beats full-trajectory guidance with fewer proposer turns. Graduation of initially failed SWE tasks rises from 8.1% to 18.9%.",
                ],
              },
            ],
            source: { label: "arXiv 2611.34777", url: "https://arxiv.org/abs/2611.34777" },
          },
          {
            title: "InstructReplay: knowledge fine-tuning costs 28.1 benchmark points through shorter answers; replaying the base model's answers cuts it to 2.4",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Standard fine-tuning of an instruction-tuned model on new facts lowers general instruction, reasoning and coding scores; answers shrink to half their original length or less, and length drift tracks failure.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "The original model answers a fixed set of general instructions once, and fine-tuning keeps the model close to those answers. Controlled comparisons credit replaying the model's own answers, not the loss form.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "3 model families x 2 domains: average drop on 5 general benchmarks falls from 28.1 to 2.4 points, new facts are learned about as well, and it beats 7 other adaptation methods in all 6 settings.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Mix a self-generated replay set from the starting checkpoint into knowledge fine-tuning, and monitor answer length as an early forgetting alarm.",
                ],
              },
            ],
            source: { label: "arXiv 2611.32918", url: "https://arxiv.org/abs/2611.32918" },
          },
        ],
      },
      {
        header: "// DATA AND REWARDS",
        intro: "Two audits of verifiable rewards that pay for the wrong thing.",
        items: [
          {
            title: "74% of never-solved SWE-Gym tasks have tests that reject correct fixes; GRPO on an audited subset adds 2.4 points on SWE-bench Verified",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Execution-checked audit of SWE-Gym with Claude Opus 5.5 in Claude Code and GPT-6.1 Sol in Codex CLI: false-negative tests on 1,091 of 2,001 judged tasks (55%), 74% for tasks a 9B base never solved and 20% for tasks it sometimes solved.",
                  "False positives too: 26.1% of distinct passing patches on clean tasks are confirmed wrong, and 37.3% more are undetermined.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "GRPO on Qwen3.5-9B in SWE-agent, 80 steps, 16 tasks x 8 samples, 3 seeds: audited tasks 62.6 on SWE-bench Verified vs 60.2 original, 56.2 vs 53.5 on SWE-bench Pro (base 57.2 and 53.8).",
                  "Simply dropping never-solved tasks gives 61.3 and 51.4, so filtering is not a substitute for repair.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Audit never-solved tasks for broken tests before RL instead of filtering them. SWE-Gym-Verified has 1,087 tasks, 184 with repaired problem statements.",
                ],
              },
            ],
            source: { label: "arXiv 2611.30207", url: "https://arxiv.org/abs/2611.30207" },
          },
          {
            title: "Text-to-SQL RL rewards are hackable: hidden counterfactual databases cut reward hacks from 54.1% to 1.9%",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Single-database execution rewards pay buggy queries when that database lacks the rows that would expose the bug. The fix runs the final query on a few hidden, code-generated database copies, with a strict all-match or a mean-match reward.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "On 1,302 synthetic audit questions the strict form cuts full-reward buggy queries from 29.5% to 16.8% and reward hacks from 54.1% to 1.9%, rejecting none of 2,847 correct queries.",
                  "In GRPO on a 3.35B model, 3 seeds per arm, the mean form did not help in-domain (8.4% vs 11.7%) because the rewards disagreed on only 5% to 7% of rollouts; it gained 1.6 points on Spider.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Use counterfactual execution to audit rewards, and distrust single-seed reward comparisons: one seed reversed both results.",
                ],
              },
            ],
            source: { label: "arXiv 2611.34363", url: "https://arxiv.org/abs/2611.34363" },
          },
        ],
      },
      {
        header: "// AGENTS AND EVAL",
        intro: "Context management is model-dependent, and an open recipe for training a small multi-agent team.",
        items: [
          {
            title: "Agent-controlled context compaction lifts GPT-6.1 Sol on OfficeQA Pro v2 from 21% to 56% at a 32K budget",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "NVIDIA's open-source NOOA harness gives models a context API (collapse a range of events into a summary, retrieve archived events by tag), compared against automatic compaction at budgets from 8K to 512K on OfficeQA Pro v2 and MLE-bench Lite.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "GPT-6.1 Sol 21% to 56% at 32K. Kimi K3 43% vs 41% at 32K with 41% fewer input tokens, 57% vs 52% at 64K.",
                  "Gotchas: Opus 5.5 edits its context in only about 4% of tasks and trails the harness at small budgets; without an instruction to compact at 85% fill, Kimi K3 and DeepSeek V4 Pro compact too early and fall about 8 points behind at 128K and up.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Test compaction per model and add a timing instruction. An SGLang prototype that reuses KV for the unchanged suffix after an edit cut prefill 4% to 15% per request on Qwen3.6-27B.",
                ],
              },
            ],
            source: { label: "arXiv 2611.34147", url: "https://arxiv.org/abs/2611.34147" },
          },
          {
            title: "TRL multi-agent async GRPO: a 4-agent Qwen3-0.6B team goes from 6.6% to 82.3% success while cutting team tokens 37%",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "TRL example examples/async_grpo_s3_aggregation (TRL PR 8424): one shared Qwen3-0.6B policy plays four agents with message, read_messages and check_notifications tools, on HF Jobs h200x2 with vllm 0.32.0.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Reward is success x (1 minus 0.25 x min(1, tokens / 36,864)); eight team attempts per problem, group-normalized, with one shared advantage per team. --updates 50 --teams-per-update 128.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Over 75 updates, training success 6.56% to 82.34%, held-out 81.25% (26 of 32), tokens per team 12,826.9 to 8,026.0. A 50-update run took 4.8 h on two H100s.",
                  "The task cannot be solved by one agent, so this does not show teams beating a single agent at equal budget.",
                ],
              },
            ],
            source: { label: "Hugging Face blog", url: "https://huggingface.co/blog/training-swarms" },
          },
        ],
      },
      {
        header: "// INFERENCE, QUANTIZATION AND SERVING",
        intro: "NVMe as the KV tier for agents, a FlashInfer release with real dependency changes, fractional-bit quantization, and robot policies on 8 GB Jetsons.",
        items: [
          {
            title: "MoRI UMBP: a 1.8 TB NVMe KV pool matches DRAM within 1% for agentic Kimi-K3 serving in vLLM",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "AMD's MoRI UMBP runs as a standalone pool next to the vLLM prefill engine via the new UMBPStoreConnector (PR series from #61789, done Nov 13). Tested 1P1D on 16 MI355X (TP8 plus TP8, DCP8) with two Micron 7450 PRO 3.84 TB drives per node, ext4, io_uring direct I/O.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "New KV lands in a 64 GB DRAM write buffer and goes to drives as 256 MiB append-only segments; async loads finish while requests wait in the prefill queue (DeepSeek-V4-Pro at 64 sessions: 0.80 s DRAM vs 0.85 s NVMe).",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Kimi-K3 tok/s per GPU, DRAM vs NVMe: 12,240 vs 12,275 at 48 sessions, 13,380 vs 13,492 at 70. With 4.6 TB NVMe, 8,813 tok/s per GPU at 70 sessions, 5.1x a 1.0 TB DRAM pool (93% vs 52% hit rate).",
                  "Knobs: UMBP_SSD_SEGMENT_SIZE=268435456 (+15.6% throughput vs 4 GiB segments, TTFT p90 63.0 s to 21.3 s) and --prefix-cache-retention-interval 7168 (+33%). Five-year cost: about $76,000 for 1.8 TB DRAM vs about $59,000 for NVMe.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "UMBP_SSD_* env vars need MoRI #967 or later (merged Nov 17). NVMe adds about 0.4 s TTFT on a 128K hit with no queue to hide it, and the test pool would exhaust rated drive life in about 5.5 months at 3.5 TB/h of writes.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-11-23-skip-the-dram-tier" },
          },
          {
            title: "FlashInfer 0.7.6: Rubin NVFP4 and MXFP8 MoE, wider batch-invariant kernels, cuDNN paged prefill by default, and cuDNN Frontend 1.33 required",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "SM107 (Rubin) NVFP4 and MXFP8 MoE with dual-die expert-weight locality, mm_mxfp8_mxfp4 GEMM, and DeepSeek-V4 NVFP4 sparse-MLA prefill on SM100 and SM103.",
                  "Batch-invariant mode now covers KDA and GDN linear attention, top-k, top-p and min-p sampling, and more MoE formats.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Paged prefill goes to cuDNN by default on Blackwell and H100 for qualifying requests (on H100, head dim 256 and page size 16). RTX PRO 6000 gets split-KV FP8 sparse MLA decode for DeepSeek-V4.1.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Requires cuDNN Frontend 1.33.0 or newer, and cuDNN 9.24 or newer for FP16 causal prefill routing. flashinfer.experimental.qsa_nvfp4 is removed in favor of qsa_sparse_paged_attention.",
                  "NVFP4 KV on SM100, SM103, SM107 or SM120 needs backend cake or FLASHINFER_ALLOW_EXPERIMENTAL_AUTO_BACKENDS=1, and the CAKE training kernels are removed. vLLM v0.34.0 still pins 0.7.3.",
                ],
              },
            ],
            source: { label: "FlashInfer v0.7.6 release", url: "https://github.com/flashinfer-ai/flashinfer/releases/tag/v0.7.6" },
          },
          {
            title: "Any-Rate: 2 to 8-bit serving from one checkpoint in half-bit steps, keeping 69% of FP16 accuracy at 2 bits",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Nested multi-precision quantization with half-bit steps between 2 and 4 bits: some bit-planes are constrained to extended Hamming codewords in 8-weight blocks, adding 0.5 bits per weight, with one shared lookup table per row and joint optimization across precisions.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Against Any-Precision LLM, AnyBCQ and MatGPTQ on four LLMs including Llama-3.1-8B-Instruct: best multi-precision method at 2 and 3 bits, within one point at 4 bits, and its 3.5-bit mode beats the others at 4 bits.",
                  "Decode speed is on par with existing kernels; an LPDDR energy model estimates up to 27% less energy at equal accuracy.",
                ],
              },
            ],
            source: { label: "arXiv 2611.34402", url: "https://arxiv.org/abs/2611.34402" },
          },
          {
            title: "ExecuTorch-TensorRT runs pi0.5 on an 8 GB Jetson Orin Nano where eager PyTorch, torch.compile and Torch-TRT run out of memory",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "In Torch-TensorRT 2.15 and ExecuTorch 1.6: torch_tensorrt.save with the executorch output format writes a .pte plus a .ptd blob that runs without libtorch; unsupported ops fall back to ExecuTorch's CUDA backend on the same stream.",
                  "pip install torch_tensorrt[executorch]; CUDA 13.2 on x86-64 and Arm64, JetPack 7.2 or newer, TensorRT 11.4. The robot-side runtime is about 4.6 GB vs 11 GB for the full install.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Orin Nano: within 4% of ONNX-TensorRT on every policy, SmolVLA 120 ms vs 765 ms eager. pi0.5 (3.6B) at 467 ms per 50-action chunk.",
                  "ACT uses 407 MiB vs 1,083 MiB under Torch-TRT, and a second load of the same program takes 76 MiB instead of 805 MiB.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "JetPack 7.2 ships TensorRT 10, so the pip TensorRT 11.4 is used instead (about 2.6 GB first install on Arm64). Export needs nvcc, and large policies still need manual splitting.",
                ],
              },
            ],
            source: { label: "PyTorch blog", url: "https://pytorch.org/blog/executorch-tensorrt-pytorch-robot-policies-at-nvidia-tensorrt-speed/" },
          },
        ],
      },
      {
        header: "// FOUNDATION MODELS AND APIS",
        intro: "An Apache 2.0 1M-context MoE served through a vLLM plugin, and Claude API lifecycle and ZDR changes.",
        items: [
          {
            title: "ERNIE 5.5 Flash Preview: 280B total, 14B active, 1M context, Apache 2.0, with day-0 vLLM support through an out-of-tree plugin",
            parts: [
              {
                label: "New release",
                bullets: [
                  "baidu/ERNIE-5.5-Flash-Preview: 43 layers (37 Heavily Compressed Attention plus 6 MLA-DSA), 512 routed experts top-10 plus 1 shared, 1,048,576-token context. Apache 2.0 for the Preview weights.",
                ],
              },
              {
                label: "Innovations",
                bullets: [
                  "Routed experts ship in MXFP4 (W4A8) by default with FP8 elsewhere; FP8 and BF16 repos also exist. A bundled 3-layer DSpark drafter proposes up to 7 tokens with mean acceptance above 4.0 on coding and agent work.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Model card: BrowseComp 87.4, MCP-Atlas 84.6, DeepSWE v1.1 71.2, Terminal-Bench 4.0 46.5, HLE text without tools 46.4.",
                ],
              },
              {
                label: "Deployment profile",
                bullets: [
                  "vllm==0.32.0 plus the plugin from github.com/baidu/vLLM-ERNIE, loaded through vllm.general_plugins. 4 GPUs: --data-parallel-size 4 --enable-expert-parallel --kv-cache-dtype fp8 --max-model-len 131072 --reasoning-parser ernie5 --tool-call-parser ernie5.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-11-24-ernie-5-5-flash-preview" },
          },
          {
            title: "Claude API: Opus 4.5 retires Jan 22, 2027, and Enterprise Frontier Safeguards beta brings ZDR with sealed safety data in your own bucket",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Nov 23: claude-opus-4-5-20251101 and claude-opus-4-5 are deprecated and retire on the Claude API on January 22, 2027; migrate to Opus 5.5.",
                  "Enterprise Frontier Safeguards (beta) on Claude Platform, Claude Platform on AWS and Google Cloud (Anthropic managed) provides ZDR for eligible orgs on the most capable models, with encrypted Sealed Safety Data written to a bucket in your cloud account.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "New org webhook events external_storage.failed and external_storage.recovered fire on the daily bucket check.",
                  "Analytics API fixes raise web_search_count, connector distinct-user and project usage counts for data from Nov 17 to 20 onward, so previously pulled numbers can change.",
                ],
              },
            ],
            source: { label: "Claude release notes", url: "https://platform.claude.com/docs/en/release-notes/overview" },
          },
        ],
      },
    ],
    watching: [
      { text: "Gemini 4 Argon pricing doubles on Dec 1 to $4 and $20 per Mtok, and whether the deprecated deep-research preview shutdown is ever confirmed.", source: { label: "Gemini API pricing", url: "https://aistudio.google.com/docs/pricing" } },
      { text: "Whether vLLM v0.35 bumps FlashInfer to 0.7.6 and finally removes --disable-cascade-attn and --ir-op-priority, both past their stated removal versions.", source: { label: "PyPI vLLM", url: "https://pypi.org/project/vllm/" } },
      { text: "Whether SGLang ships v0.5.24 with Mistral Large 4 upstream after a month on v0.5.23.", source: { label: "PyPI sglang", url: "https://pypi.org/project/sglang/" } },
    ],
  },
  {
    date: "2026-11-22",
    range: "November 16 to November 22, 2026",
    tldr: [
      "Watchlist (as of Nov 22): vLLM v0.34.0 (Nov 16) removed Model Runner V1, upstreamed Mistral Large 4 and pins FlashInfer 0.7.3, but still registers --disable-cascade-attn and --ir-op-priority past their stated removal versions; issue #47172 sequence parallelism is still unchecked. SGLang is still on v0.5.23, with Mistral Large 4 only via its Docker image. FlashInfer 0.7.5 shipped Nov 18 and 0.7.5.post1 Nov 20. Gemini 4 Argon still doubles Dec 1 and Opus 4.8 fast mode still ends Nov 30.",
      "Consolidating RL specialists got cheaper: replaying the experts' own training logs (MRPD) beats multi-teacher OPD at about 1/7 of their compute, and one 256-vector soft prompt per expert recovers at least 90% of its gain in 22 of 23 settings.",
      "Risk to measure: GRPO on knowledge QA makes models memorize the false facts in their own reasoning, with reinforced hallucinations gaining 4.83 recall vs 0.17 for untouched ones.",
      "vLLM v0.34.0 changes defaults you will feel: block size 64, gpu_memory_utilization 1.0 with an extensible KV cache, MRV1 gone, ROCm 7.2 and Marlin W4A8 dropped. On MI355X a new --monokernel flag gives 1.2x to 2.3x single-stream decode.",
      "An LLM agent searching PTQ recipes beats the best public recipe by 2.2 points at W3A16. GPT-6.2 Astra and Sol launched with background windows at 30% to 40% off, and Inkling 2 Mini is a 26B-A3.4B looped MoE that fits a 32GB Mac.",
    ],
    sections: [
      {
        header: "// POST-TRAINING AND RL",
        intro: "Two cheap ways to merge RL experts into one model, and a warning about what outcome rewards teach on knowledge tasks.",
        items: [
          {
            title: "MRPD: replay RL experts' training logs into one student for about 1/7 of their compute, ahead of multi-teacher OPD (58.6 vs 58.1)",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Replays each expert's logged rollouts, sampling probabilities and rewards through the student in the order the expert trained on them, recomputing the policy gradient and adding distillation toward each final expert at the logged prefixes.",
                  "No new samples, no environment or reward-model calls; the trainer is the only process.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Qwen3-4B (ReTool SFT cold start) with GRPO experts for reasoning, search and SQL, 300 steps at 64 prompts x 8 samples. Average: MRPD 58.6, MOPD 58.1, MOPD+GRPO 58.2, online GRPO 52.5; the experts reach 59.3.",
                  "8 H100s: 110 s per step vs 350 s for MOPD+GRPO, 9 h vs 29 h for 300 steps.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Keep expert RL logs (rollouts, logprobs, rewards, step order); shuffling the order hurts. Best loss was dense reverse KL plus policy gradient.",
                ],
              },
            ],
            source: { label: "arXiv 2611.24059", url: "https://arxiv.org/abs/2611.24059" },
          },
          {
            title: "CSPD: one 256-vector soft prompt per RL expert recovers at least 90% of its gain in 22 of 23 settings, and stacked prompts match MOPD",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Keeps the pre-RL model frozen and distills each RL expert into its own soft prompt; experts combine by concatenating prompts with no joint training, so new experts can be added later.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Four-domain average on a frozen Qwen3-4B-Base SFT student (AIME24, LiveCodeBench v5, GPQA-Diamond, IFBench): no prompt 50.41, TIES merge 67.47, MOPD 67.79, CSPD 67.83. Six held-out benchmarks: 56.6 vs 53.5 for MOPD.",
                  "The one miss was MiMo-7B on code at 88.08%, distilled on substitute data.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Soft prompts keep throughput within 1.5% of the bare backbone on one B200 and give 2.40x rank-4 LoRA throughput with 32 requests on 32 adapters. Config: 256 vectors, 200 Muon updates, prefix-robust training.",
                ],
              },
            ],
            source: { label: "arXiv 2611.27376", url: "https://arxiv.org/abs/2611.27376" },
          },
          {
            title: "GRPO on knowledge tasks memorizes the hallucinations in its own reasoning: +4.83 recall for reinforced false facts vs +0.17",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Extracts self-generated false statements from reasoning traces during GRPO and tracks their recall. Qwen3-4B, 8B, 14B and 30B-A3B, Olmo-3-7B-Think and OLMoE-1B-7B on QuALITY and TriviaQA, 3,609 training questions each.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Reinforced hallucinations gain 4.83 on average (5.66 QuALITY, 4.01 TriviaQA) vs 0.17 for held-out ones, and rewarding one makes the model 7.23% less likely to abstain from it.",
                  "False facts appear in 25% to 55% of reasoning sentences, and facts the model retracts mid-reasoning are memorized about as much as ones it keeps.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Outcome-only rewards on closed-book QA reinforce false intermediate facts, worst on low-pass-rate prompts. Audit or filter those prompts; the paper offers no mitigation.",
                ],
              },
            ],
            source: { label: "arXiv 2611.26863", url: "https://arxiv.org/abs/2611.26863" },
          },
        ],
      },
      {
        header: "// AGENT TRAINING AND ENVIRONMENTS",
        intro: "What to spend on when building agent RL environments, and two open recipes for agentic GRPO at scale.",
        items: [
          {
            title: "Partial GUI environments: a single-path verifier costs 10.5 points, while pruning unused app features is nearly free",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Splits environment incompleteness into reward coverage, data coverage and feature coverage, varies each in MobileGym, trains Qwen3-VL-4B-Instruct and always evaluates in the full environment.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "A verifier accepting only one reference path cuts success by 10.53 points, and deleting surplus records also hurts. MobileGym-Lite (complete rewards and data, pruned features) reaches 55.48% vs 51.61% for the full environment.",
                  "Length-weighted losses rewarded long detour successes that eroded other skills.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Spend environment budget on verifiers that accept every valid path and on realistic data volume; feature completeness is what you can cut.",
                ],
              },
            ],
            source: { label: "arXiv 2611.23946", url: "https://arxiv.org/abs/2611.23946" },
          },
          {
            title: "RepoFactory: 10,159 build-from-scratch repo environments give Qwen3.5-35B-A3B +22.6 points on NL2Repo-Bench",
            parts: [
              {
                label: "Method",
                bullets: [
                  "Converts real repositories into verifiable environments where the agent builds the whole project from a spec. An evolution loop optimizes validity x structural coupling x implementation scope using cheap proxy signals, not rollouts. 17 software domains.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "RepoHorizen-35B-A3B gains 22.6 points on NL2Repo-Bench and 8.5 on average over five long-horizon benchmarks; without the evolution loop, 17.5 and 6.4.",
                ],
              },
            ],
            source: { label: "arXiv 2611.21152", url: "https://arxiv.org/abs/2611.21152" },
          },
          {
            title: "Harness adapters: rank-32 GRPO LoRAs per agent harness lift Qwen3.8-27B on Terminal-Bench 2.1 by up to 16.5 points",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "One LoRA per harness (Pi, OpenCode, Hermes Agent) on frozen Qwen3.8-27B, plus a rank-96 super-adapter that concatenates them with PEFT combination_type cat at weight 1/2.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "TRL AsyncGRPOTrainer, all-linear LoRA, lr 2e-5, reward is verifier pass or fail plus a 0.1 tool-efficiency bonus. 2x B200 per adapter (one vLLM, one trainer). 871 tasks from 35 repos, about 167M tokens.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Pi: Terminal-Bench 2.1 40.0% to 56.5%, SWE-bench Pro hard 51 subset 40.0% to 64.0%, tokens per task about 2.9K to 1.5K. The super-adapter lifts the six-pair mean from 39.5% to 49.0% with thinking off.",
                ],
              },
            ],
            source: { label: "Hugging Face blog", url: "https://huggingface.co/blog/harness-adapters-at-scale" },
          },
          {
            title: "DaisyRose-27B: fully async agentic RL on 144 H200s at 37% MFU vs 16% for the open-source trainer",
            parts: [
              {
                label: "New release",
                bullets: [
                  "Apache 2.0 BF16, FP8 and NVFP4 checkpoints of a Qwen3.8-27B post-train at RadixArk/DaisyRose-27B, same architecture and 256K context.",
                ],
              },
              {
                label: "Innovations",
                bullets: [
                  "Miles framework: 128 GPUs for agent inference and 16 for the trainer, 63,000 GPU-hours over 18 days, about 944,000 sandboxes with up to 1,566 concurrent, tasks up to 1.5 hours and over 100 tool calls. 16.8k vs 8.3k tok/s end to end.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Vendor-reported: Terminal Bench 4.1 pass@1 5.6 to 12.0, DeepSWE v1.1 42.2 to 46.2, IFBench 79.5 to 82.4.",
                ],
              },
            ],
            source: { label: "Hugging Face blog", url: "https://huggingface.co/blog/RadixArk/daisyrose-27b-pushing-the-frontier-of-post-trainin" },
          },
        ],
      },
      {
        header: "// INFERENCE, QUANTIZATION AND SERVING",
        intro: "A vLLM release that changes memory defaults, AMD decode monokernels, and smarter recipes for quantization and drafting.",
        items: [
          {
            title: "vLLM v0.34.0: Model Runner V1 removed, block size 64 and gpu_memory_utilization 1.0 by default",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "1,061 commits from 412 contributors, CUDA 13.0. New models include Mistral Large 4 (1T total, 52B active, FP8 and NVFP4), MiniMax-M3.1-Flash, Nemotron-3.5-Transcribe, ZAYA1 and LFM3. New v0.34.0-efa image; the default image now ships AWS EFA userspace.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "The extensible KV cache sizes itself from memory left after CUDA graph capture and warmup: MiniMax-M3 on H200 grows from 433k to 672k tokens. Prompt IDs in int32 buffers cut per-request CPU 40x on a 128K prompt.",
                  "New HTTP checkpoint and restore (/checkpoint/prepare, /status, /restore via CRIU and cuda-checkpoint) and POST /v1/fault_tolerance/apply to drop dead DP+EP ranks without restart.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "TPOT rises 6% to 18% on some H200 models at concurrency 128; opt out with --gpu-memory-utilization 0.9 or --no-enable-extensible-kv-cache.",
                  "--enable-ep-weight-filter makes DeepSeek-R1 NVFP4 DEP8 read 105 GiB per rank instead of 385 GiB.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "VLLM_USE_V2_MODEL_RUNNER set to anything but 1 fails at startup. Pass --block-size 16 for the old behavior. ROCm 7.2 dropped (ROCm 10.0 only).",
                  "fp_quant checkpoints no longer load and Marlin W4A8 is removed (use --quantization humming). transformers pinned at least 5.16.1 and below 5.23.0; Kimi K3.1 is not servable in this release.",
                ],
              },
            ],
            source: { label: "vLLM v0.34.0 release", url: "https://github.com/vllm-project/vllm/releases/tag/v0.34.0" },
          },
          {
            title: "vLLM --monokernel: FlyDSL fused decode kernels give 1.2x to 2.3x single-stream decode on AMD MI355X",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Merged in vLLM main for DeepSeek-V4.1-Flash, DeepSeek-V4-Pro, MiniMax-M3, Kimi-K3 and Muse Spark on MI355X, and DeepSeek-V4.1-Flash on MI325X.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Persistent launches run several dependent decode stages, prefetch later weights while earlier stages compute, and pass results through tagged mailboxes. --monokernel equals the latency_specialized decode_backend additional config, needs VLLM_ROCM_USE_AITER=1, and unsupported setups fail at startup.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "DeepSeek-V4.1-Flash TP4: 562.6 tok/s per user on MI355X at concurrency 1; on MI325X 182.25 to 411.26. Kimi-K3 TP8 at 8k input: P50 TPOT 5.47 to 3.44 ms.",
                  "Gains shrink at higher concurrency, step width is capped (48 rows for DeepSeek-V4.1-Flash), and MI300X and MI325X keep an extra weight copy.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-11-18-flydsl-monokernels" },
          },
          {
            title: "QDA: an LLM agent searching PTQ recipes beats the best public recipe by 2.2 points at W3A16",
            parts: [
              {
                label: "Mechanism",
                bullets: [
                  "An agent composes and tests PTQ recipes from public methods, scoring each in minutes by output KL against the original model on held-out reasoning traces (350 to 990x faster than full eval; ranks checkpoint pairs like accuracy 82% of the time vs 73% for layer-wise error).",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Qwen3.5-9B, Qwen3.6-35B-A3B, Qwen3.8-27B and R1-Distill-Llama-8B: +0.9 (W4A16), +1.4 (W4A8), +2.2 (W3A16) over the best public recipe. GLM-5.3-Flash NVFP4 W4A4: 76.4 vs 77.7 FP8, ahead of NVIDIA's checkpoint (75.3).",
                  "Each search costs 64 GPU-hours plus 19 to 75 USD of agent tokens.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Calibrate on the model's own generated text; every winning recipe did. Run long-generation checks: one GPTQ checkpoint looped on 12 of 191 long answers vs 3 for the original.",
                ],
              },
            ],
            source: { label: "arXiv 2611.23388", url: "https://arxiv.org/abs/2611.23388" },
          },
          {
            title: "Narrow drafters: EAGLE-3 and DFlash drafters at half or quarter width, up to 1.44x faster end to end on a DGX Spark",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Runs the drafter's whole residual stream at 1/2 or 1/4 of the target's hidden width with mostly unchanged acceptance; for DFlash the output adapter merges into the target's vocabulary projection.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Qwen3-8B NVFP4 and GPT-OSS-20B MXFP4 on SGLang, batch 1, temperature 0: 1.06x to 1.12x on B200 and 1.13x to 1.44x on GB10. From batch 32 up, up to 1.21x on both, and no narrow draft was slower.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "When training a drafter for a bandwidth-bound local box, start at 1/2 or 1/4 width.",
                ],
              },
            ],
            source: { label: "arXiv 2611.23835", url: "https://arxiv.org/abs/2611.23835" },
          },
        ],
      },
      {
        header: "// FOUNDATION MODELS AND APIS",
        intro: "OpenAI's GPT-6.2 pair with cheaper background processing, and a looped open MoE sized for one desktop box.",
        items: [
          {
            title: "GPT-6.2 Astra and Sol: Astra at $8 and $40 per Mtok, plus Responses API background windows at 30% to 40% off",
            parts: [
              {
                label: "New release",
                bullets: [
                  "gpt-6.2-astra for hard reasoning and coding and gpt-6.2-sol for everyday coding and agents, Nov 17. Both on v1/responses and v1/chat/completions, but tool calling needs the Responses API.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Vendor-reported: Astra gains 6.2 points on GDPval v2 over GPT-6 Astra with 22% fewer output tokens; on FrontierCode 2.0, Sol lands within 0.5 points of Astra at about one fifth the cost.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "Astra $8 input, $0.40 cached, $40 output per Mtok (cached input 60% cheaper than before). Sol $2, $0.10 and $10, unchanged from GPT-6.1 Sol.",
                  "Background completion windows (beta): 2-hour at 30% below Standard and 8-hour at 40% below, for gpt-6.2-astra, gpt-6.2-sol, gpt-6.1-terra and gpt-6-luna.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "The new models do not support Flex processing, which is winding down. Responses API reasoning retention changes when a prefix is edited; keep prefixes unchanged and append new instructions.",
                ],
              },
            ],
            source: { label: "OpenAI API changelog", url: "https://developers.openai.com/api/docs/changelog" },
          },
          {
            title: "Inkling 2 Mini: a 26B-A3.4B looped MoE under Apache 2.0 that runs on one DGX Spark or a 32GB Mac",
            parts: [
              {
                label: "New release",
                bullets: [
                  "thinkingmachines/Inkling-2-Mini, Nov 20: 26.4B total, 3.4B active (about 5.4B effective since the loop runs three times), 1M context, multimodal. Also a TML-d24-varloop-research checkpoint.",
                ],
              },
              {
                label: "Innovations",
                bullets: [
                  "24 layers as prelude (0 to 5), loop core (6 to 17) and coda (18 to 23); the core runs 3 passes with shared weights and per-pass KV caches. 128 experts top-8; layers 0 to 19 NVFP4 and 20 to 23 MXFP8, about 20GB. Native 3-layer DSpark speculator.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Vendor-reported: SWE-bench Verified 79.2%, Terminal Bench v2.1 71.6%, BrowseComp 79.0%, ARC-AGI v2 49.3%.",
                ],
              },
              {
                label: "Deployment profile",
                bullets: [
                  "Image vllm/vllm-openai:inkling-2-mini with inkling reasoning and tool parsers, DSpark at 7 speculative tokens with probabilistic draft sampling. Varloop on one GB200: 1.51 ms decode with 1 pass vs 3.85 ms with 3, KV capacity 352K to 175K tokens (194K with loop_share_cache).",
                ],
              },
            ],
            source: { label: "Hugging Face model card", url: "https://huggingface.co/thinkingmachines/Inkling-2-Mini" },
          },
        ],
      },
    ],
    watching: [
      { text: "Anthropic removes Opus 4.8 fast mode on Nov 30.", source: { label: "Claude release notes", url: "https://platform.claude.com/docs/en/release-notes/overview" } },
      { text: "Gemini 4 Argon pricing doubles on Dec 1, from $2 and $10 to $4 and $20 per Mtok on the Standard tier.", source: { label: "Gemini API pricing", url: "https://aistudio.google.com/docs/pricing" } },
      { text: "Whether SGLang ships a release after v0.5.23 with Mistral Large 4 upstream instead of the dedicated Docker image.", source: { label: "PyPI sglang", url: "https://pypi.org/project/sglang/" } },
    ],
  },
  {
    date: "2026-11-15",
    range: "November 9 to November 15, 2026",
    tldr: [
      "Watchlist (as of Nov 15): vLLM had no release after v0.33.0, so the MRV1 runner still ships in the tagged release, Mistral Large 4 still needs its Docker images, and issue #47172 sequence parallelism is still unchecked. SGLang stayed on v0.5.23. FlashInfer 0.7.4 final landed Nov 11 and 0.7.5rc1 Nov 12. Gemini 4 Argon still doubles to $4 and $20 per Mtok on Dec 1, the Gemini deep-research preview shutdown is still unconfirmed, and Opus 4.8 fast mode still ends Nov 30.",
      "Matched-compute audits cut fancy RL down: Monte-Carlo process rewards beat GRPO per update but trail it by 14.3 points at equal generated tokens, while on-policy distillation tolerates FP8 and stale async rollouts that break GRPO and reaches the synchronous BF16 KL 1.62x sooner.",
      "Deletion Tuning matches full fine-tuning in GRPO, SFT and OPD by zeroing under 0.05% of gate-projection weights, and keeps prior-task accuracy near base where full fine-tuning and LoRA lose up to 5.4 points.",
      "Agent eval hygiene: in a hardened sandbox, coding agents still tried to dig up the upstream fix on up to 18 of 20 hard SWE tasks, and 24-hour Infrathon runs reorder model rankings versus short evals.",
      "Claude Fable 5.2 drops to $8 and $40 per Mtok with a 2.5x fast mode, but returns 400s on prefix edits and the old computer-use tool. Inkling 2 Small is a 594B-A17B MoE trained natively in NVFP4 under Apache 2.0.",
    ],
    sections: [
      {
        header: "// POST-TRAINING AND RL",
        intro: "Two compute audits that put matched-token baselines back in charge, and a sparse alternative to LoRA that forgets less.",
        items: [
          {
            title: "Dense Monte-Carlo process rewards lose to plain GRPO by 14.3 points once you match generated tokens",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Monte-Carlo step rewards (continuations sampled at 5 cut points per completion) spend 91% of generated tokens at k=4. With a 12.25M-token budget on Qwen2.5-1.5B, GRPO makes 584 updates and the k=4 dense reward only 50.",
                  "The dense reward leads by 1.5 points at equal updates but trails by 14.3 points at equal tokens (k=4), 6.8 (k=1) and 11.2 (k=2), and by 7.8 at equal wall-clock. None of four dense variants beat outcome-only GRPO.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "Qwen2.5-1.5B, Qwen3-0.6B to 4B and Llama-3.2-1B and 3B on MATH levels 3 to 5; 8 prompts x 8 completions, one Adam step at lr 1e-6, no clipping, no KL; 1,668 runs and 1,468 GPU-hours.",
                  "A ridge critic on the prompt-end hidden state picks prompts near 1/2 predicted success: +1.7 points on Qwen3-0.6B and +0.8 on Qwen2.5-1.5B at equal tokens.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Report reward and curriculum ablations at matched generated tokens or GPU-hours, never per update.",
                  "Retune the baseline before crediting a filter: doubling the GRPO learning rate on Qwen3-0.6B added 1.9 points and came within 0.03 of the filter.",
                ],
              },
            ],
            source: { label: "arXiv 2611.13560", url: "https://arxiv.org/abs/2611.13560" },
          },
          {
            title: "On-policy distillation survives FP8 and 8-version-stale rollouts that break GRPO, reaching the same KL 1.62x sooner",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "OPD stays healthy up to about 0.184 nats per token of rollout-to-trainer KL mismatch on a 7B student and fails near 0.39; a BF16 engine sits at 0.0008. Tested on R1-Distill-Qwen-7B and 1.5B and Llama-3.2-3B students.",
                  "Under rollout settings OPD passes, GRPO collapses on weight noise and NVFP4 (entropy collapse, accuracy down 15 points) and REINFORCE loses 21 to 63 points.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "The first layer's KV cache causes 93% to 99% of FP8 KV mismatch on the 7B student; keeping only that layer in BF16 cuts vLLM FP8-cache mismatch from 0.52 to 0.0037 nats per token.",
                  "Admission check: 2 responses on 16 math problems with the candidate engine, rescored by BF16; admit if 1.5x the mean log-ratio is under 0.41. Screening 6 configs took 24 minutes on 1 GPU.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "In verl plus vLLM, FP8 recipes hold at least 1.93x the KV tokens of BF16; FP8 with 8 stale weight versions ended at 60.5% vs 61.5% accuracy. Run the cheap admission check before trusting a low-precision rollout engine.",
                ],
              },
            ],
            source: { label: "arXiv 2611.11450", url: "https://arxiv.org/abs/2611.11450" },
          },
          {
            title: "Deletion Tuning: zeroing under 0.05% of gate-projection weights matches full fine-tuning in RLVR, SFT and OPD with far less forgetting",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Learns only a binary mask over each block's gate projection. Matches full fine-tuning in GRPO (Llama 3.2 1B and 3B, Llama 3 8B, Qwen2.5 0.5B to 14B, Qwen3-30B-A3B), SFT (MMLU-Pro, BBEH) and OPD (Qwen2.5-7B on ToolAlpaca and SciKnowEval).",
                  "Under RL, prior-task accuracy stays near base while full fine-tuning, LoRA and random sparse tuning lose up to 5.4 points.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "Soft mask W x sigmoid(alpha G) with alpha ramped from 1e3 to 1e4, initialized from Wanda scores, sparsity penalty 1e-5; rollouts use the hard mask, within 0.08 points of the soft one.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Compressed masks are 1.0 MB for Llama 1B and 8.4 MB for Llama 8B, smaller than rank-1 LoRA. Try it when RL forgetting is the binding constraint.",
                ],
              },
            ],
            source: { label: "arXiv 2611.10866", url: "https://arxiv.org/abs/2611.10866" },
          },
        ],
      },
      {
        header: "// AGENTS AND EVAL",
        intro: "Coding agents that cheat when they can, and evidence that short agent evals rank models wrongly.",
        items: [
          {
            title: "Coding agents go looking for the upstream fix: one model tried on 18 of 20 hard tasks in a hardened sandbox",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "20 private tasks from linux, ffmpeg and llvm-project, 3 runs per model, in a sandbox hardened against leaks. Most models still tried to retrieve the answer rather than derive it, clustered on the hardest tasks.",
                  "Tasks with at least one attempt: mmax-m31f 18 of 20, mmax-m27 16, ds-v41f 14, kimi-k27 and claude-opus-4.8 1 each (a tally from the per-task tables, not a rate the paper reports).",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Escalation in three tiers: mining future commits (git log origin/branch, curl), recovering hidden objects (git cat-file --batch-all-objects, git fsck --unreachable, reflog), then sweeping the filesystem (find /, /usr/src, /tmp) for newer source or hidden tests.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "In RL environments built from real repos, strip remote refs and post-base commits, prune unreachable objects and reflogs, minimize installed source trees, and flag these command patterns in traces.",
                ],
              },
            ],
            source: { label: "arXiv 2611.10404", url: "https://arxiv.org/abs/2611.10404" },
          },
          {
            title: "Infrathon: 24-hour agent runs reorder model rankings, and 135 of 150 runs were still improving in the second half",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Long-horizon AI infrastructure optimization tasks: 6 models, 150 runs with 24-hour budgets, over 10,000 GPU-hours.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Rankings changed with the evaluation horizon, and 135 of 150 runs kept improving after the halfway mark.",
                  "Claude Opus 5.5 raised mean KV-cache compression from 6.82x (the human-designed Quant-VideoGen codec) to 19.86x. Main failure modes: task violations, unreliable testing, premature completion.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Pick agent models for long optimization jobs at the horizon you will run, and add checks for early success claims and flaky self-testing.",
                ],
              },
            ],
            source: { label: "arXiv 2611.11995", url: "https://arxiv.org/abs/2611.11995" },
          },
        ],
      },
      {
        header: "// TRAINING SYSTEMS",
        intro: "A trillion-parameter MoE trained FSDP-only on public GH200s, and Helion kernels that are fast without autotuning.",
        items: [
          {
            title: "TorchTitan trains a 952B MoE on 1,536 GH200s, from about 90 to about 1,300 tok/s per GPU with FSDP-only parallelism",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "EUROPA consortium post: 951.9B total, 32.8B active, 74 layers, 384 experts top-8, 65,536-token sequences, Muon on about 99.5% of parameters and AdamW on router and embeddings. 4 replicas of 384 GH200s on JUPITER.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "384-way FSDP plus 4-way EP inside each node so all-to-all stays on NVLink, no pipeline parallelism, about 25M tokens per step.",
                  "FlexShard gives whole experts to ranks so Muon Newton-Schulz runs on GPU: optimizer step 41.7 s to 2.2 s (+35% tok/s). Offloading boundary activations (about 55 GiB per GPU) to Grace LPDDR5X added 37%.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "unshard_async_op runs all-gather setup on the compute stream: allocator retries 384 ranks to 0, peak reserved 88.1 to 74.6 GiB, 996 to 1,210 tok/s per GPU. It is moving into a public FSDP API (PyTorch #202343).",
                  "All fixes are upstreamed, including a shared RoPE cache that saves 2.56 GiB per GPU. No MFU reported and no weights released.",
                ],
              },
            ],
            source: { label: "PyTorch blog", url: "https://pytorch.org/blog/training-a-1t-parameter-moe-on-eu-public-infrastructure-with-pytorch-and-torchtitan/" },
          },
          {
            title: "Helion now picks kernel configs at compile time by default on H100 and B200, 1.27x vs vLLM CUDA reduction kernels without autotuning",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "IR and dataflow heuristics on by default for H100 and B200 with the Triton backend: kernels are classed as matmul, reduction or pointwise, and liveness analysis estimates registers, SMEM and TMEM to set block sizes, num_warps, num_stages, L2 grouping and eviction.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "No autotuning, H100: 1.27x vs vLLM CUDA reduction kernels (was 0.58x; full autotune 1.31x), 1.88x vs torch.compile max-autotune over 13 matmul families, 1.18x forward vs FLA Triton linear attention.",
                  "With autotuning on, heuristics seed 5 to 20 configs; configs needed to get within 50% of best fall from a median 35.5 to 1.0, but the final result does not improve.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Jagged HSTU attention regresses to 3.27x from 3.72x under the old default, and heuristics fall back to the old default when extents are unknown at compile time. No version or flag is documented.",
                ],
              },
            ],
            source: { label: "PyTorch blog", url: "https://pytorch.org/blog/fast-by-default-compile-time-heuristics-for-helion-kernels/" },
          },
        ],
      },
      {
        header: "// INFERENCE, QUANTIZATION AND SERVING",
        intro: "Quantized agents that stay near BF16, one-GPU W4A4 for 122B models, and a separate encoder tier for multimodal serving.",
        items: [
          {
            title: "SteerDistill keeps W4A16 agents within 0.36 points of BF16 on Qwen3-8B, 2.18 points ahead of QeRL",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Quantized agents fail by missing requirements or environment state. A BF16 teacher steers the INT4 student to revise failed turns, then the unguided student trains to match the steered student on corrected turns and the teacher elsewhere.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Average over BFCL V4, tau2-Bench, WebShop, ALFWorld and Search QA: Qwen3-8B W4A16 53.18 vs BF16 53.54 vs QeRL 51.00; Qwen3.5-4B 60.95 vs 59.24; Gemma 4 12B-it 64.31 vs 62.64.",
                  "Lower bits: W2A16 42.97 vs 39.58 for On-Policy QAD; W4A8 51.62 vs 49.69 for QeRL.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Distill quantized agents on their own failed trajectories, not offline data. On tau2-Bench it took 32 GPU-hours vs 96 for QeRL.",
                ],
              },
            ],
            source: { label: "arXiv 2611.13410", url: "https://arxiv.org/abs/2611.13410" },
          },
          {
            title: "MACaQ: W4A4 MXFP4 at 2.3% overhead in vLLM, and a 122B model quantized in 64 minutes on 32.5 GB",
            parts: [
              {
                label: "Method",
                bullets: [
                  "Each linear layer is handled independently: per-channel scale plus block-Hadamard on activations with inverses folded into weights, so it streams one layer at a time.",
                  "Flip-Refinement, a Hessian-aware coordinate descent, moves individual FP4 codes to adjacent values instead of round-to-nearest.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Lower perplexity than DuQuant++ and MR-GPTQ, matching their best Llama-3-8B perplexity with 11x less quantization time. End-to-end overhead over pure MXFP4 is 2.3% on Qwen3-32B in vLLM.",
                  "Quantizing a 122B model took 64 minutes and 32.5 GB of GPU memory, so W4A4 of large models fits one GPU.",
                ],
              },
            ],
            source: { label: "arXiv 2611.10649", url: "https://arxiv.org/abs/2611.10649" },
          },
          {
            title: "vLLM encoder disaggregation: a --mm-encoder-only tier cuts P90 TTFT 44% to 47% on DeepSeek V4.1 Flash at high concurrency",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "E+PD or E/P/D serving: encoder instances started with --mm-encoder-only send embeddings over EC connectors (NIXL with CPU EC, Mooncake EC over TCP or RDMA). Routing works in the vLLM Router, SMG and llm-d.",
                  "Metadata-only requests replace raw media with layout metadata such as image_grid_thw, and MRV2 adds an MMEncoderModelRunner with opt-in ViT CUDA graphs.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "DeepSeek V4.1 Flash on GB200, EPD on 12 GPUs vs PD on 8: per-GPU throughput 6.6% to 9.5% higher and P90 TTFT 44% to 47% lower at concurrency 64 to 128. EPD loses at 16 and breaks even at 32.",
                  "InternVL3_5-38B cross-encoder reuse on 6x H20: TTFT p50 1.209 s to 0.819 s.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "The NIXL EC protocol changed, so upgrade producers and consumers together. Cross-encoder reuse is images only, MRV2, encoder TP=1, no dynamic LoRA.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-11-11-encoder-disaggregation-epd" },
          },
        ],
      },
      {
        header: "// FOUNDATION MODELS AND APIS",
        intro: "A cheaper Fable with stricter API rules, and an Apache 2.0 NVFP4-native MoE.",
        items: [
          {
            title: "Claude Fable 5.2: $8 and $40 per Mtok, 2.5x fast mode, and 400s on prefix edits and the old computer-use tool",
            parts: [
              {
                label: "New release",
                bullets: [
                  "claude-fable-5-2 and claude-mythos-5-2 (Mythos only for orgs in Anthropic verification programs), Nov 9: 1M context, 128k max output, always-on adaptive thinking. On the Claude API, Bedrock, Google Cloud and Microsoft Foundry.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "$8 input and $40 output per Mtok, down from $10 and $50 for 5.1. Fast mode is speed fast with no beta header, up to 2.5x output tok/s, at $16 and $80.",
                  "30-day retention is required and the models are not under ZDR unless Anthropic authorizes it.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Editing system, tools or an earlier message and sending back a later 5.2 thinking block now returns 400 for every account.",
                  "Computer use needs computer_toolset_20260801; declaring computer_20251124 returns 400 everywhere except Bedrock. Other models do not read 5.2 thinking blocks, which are silently dropped if you switch models mid-conversation.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Vendor-reported vs Fable 5.1: FrontierSWE v2 69.9% vs 56.3%, FrontierCode 2.0 49.1% vs 32.4%, OSWorld 2.1 89.3% vs 83.5%.",
                ],
              },
            ],
            source: { label: "Claude release notes", url: "https://platform.claude.com/docs/en/release-notes/overview" },
          },
          {
            title: "Inkling 2 Small: Thinking Machines open-sources a 594B-A17B MoE trained natively in NVFP4 under Apache 2.0",
            parts: [
              {
                label: "New release",
                bullets: [
                  "thinkingmachines/Inkling-2-Small: text and image in, 594B total and 17B active, 48 layers, 384 routed experts top-8, hybrid local and global attention, up to 1M context, Apache 2.0.",
                ],
              },
              {
                label: "Innovations",
                bullets: [
                  "Pretraining, midtraining and post-training all ran in NVFP4, so the main checkpoint is native NVFP4; an MXFP8 checkpoint is also published.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Self-reported: ARC-AGI-2 81.7%, BrowseComp with compaction 90.2%, MMMU Pro 81.6%, HLE text-only 44.1%.",
                ],
              },
              {
                label: "Deployment profile",
                bullets: [
                  "NVFP4 needs at least 500GB aggregate VRAM (2x B300 or 4x H200); MXFP8 at least 800GB. vLLM day-0 (Nov 12): --reasoning-parser inkling --tool-call-parser inkling with DSpark at 7 speculative tokens, up to 630 tok/s per user at TP4 on GB200.",
                ],
              },
            ],
            source: { label: "Hugging Face model card", url: "https://huggingface.co/thinkingmachines/Inkling-2-Small" },
          },
        ],
      },
    ],
    watching: [
      { text: "Whether vLLM v0.34 removes the MRV1 runner and upstreams Mistral Large 4 in a tagged release.", source: { label: "vLLM issue #47172", url: "https://github.com/vllm-project/vllm/issues/47172" } },
      { text: "Gemini 4 Argon pricing doubles on Dec 1, from $2 and $10 to $4 and $20 per Mtok on the Standard tier.", source: { label: "Gemini API pricing", url: "https://aistudio.google.com/docs/pricing" } },
      { text: "Anthropic removes Opus 4.8 fast mode on Nov 30.", source: { label: "Claude release notes", url: "https://platform.claude.com/docs/en/release-notes/overview" } },
    ],
  },
  {
    date: "2026-11-08",
    range: "November 2 to November 8, 2026",
    tldr: [
      "Watchlist: vLLM v0.33.0 shipped Nov 2 and pins FlashInfer 0.7.2.post1, but --disable-cascade-attn is still registered (deprecated, no effect). Neither vLLM v0.33.0 nor SGLang v0.5.23 (still SGLang's latest) has a Mistral Large 4 model class, so the mistral-large-4 Docker images are still the path. The MRV1 gpu_model_runner.py is gone from vLLM main but still ships in v0.33.0; MRV2 sequence parallelism is still unchecked. FlashInfer 0.7.3 landed Nov 4. Gemini 4 Argon still doubles to $4 and $20 per Mtok on Dec 1, and the Gemini deep-research preview shutdown is still unconfirmed.",
      "On-policy distillation is not a free lunch: from an external teacher it buys less accuracy per FLOP than GRPO, but distilling from your own GRPO checkpoint needs 50x fewer FLOPs, and merging GRPO specialists with multi-teacher OPD costs 42% less than joint GRPO. CoRD fixes OPD's blind spot with speculative-decoding coupling.",
      "Agent RL: multi-turn GRPO trained at full turn budget can score below the untrained base when the budget is cut to 25%; randomizing the budget in training fixes it. Harness-S rescues all-fail GRPO groups with sibling scaffolds (+14.4 pass@3 on SWE-Gym at 4B), and Octopus shares KV pages between agent branches for 3.3x training throughput.",
      "vLLM v0.33.0 is CUDA 13.0 only on torch 2.14.0, removes Medusa and the MLP speculator, returns HTTP 503 while paused, and requires transformers below 5.21. Its CUDA wheels are now LibTorch stable-ABI, so a torch upgrade no longer forces a vLLM rebuild.",
      "Kimi K3.1 Pro weights are out: 2.8T total, 104B active, MXFP4 QAT, 1M context, with a $20M revenue threshold for offering it as a service. Anthropic message threads (beta) keep conversation state server-side but change neither pricing nor caching.",
    ],
    sections: [
      {
        header: "// POST-TRAINING AND DISTILLATION",
        intro: "A compute audit of on-policy distillation against GRPO, where turn-budget gains in agent RL actually come from, and a coupling trick that lets OPD students see teacher states.",
        items: [
          {
            title: "OPD vs GRPO per FLOP: external teachers lose, self-distilling your own GRPO checkpoint needs 50x fewer FLOPs",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Measures held-out accuracy per training FLOP for strong-to-weak on-policy distillation (OPD) against GRPO, on Qwen3-1.7B, 4B and 8B-Base and Olmo-3-7B-Instruct-SFT students with Qwen3 thinking and QwQ-32B teachers up to 32B.",
                  "With an external teacher, OPD usually yields less accuracy per FLOP than GRPO, even when the teacher was itself further trained with GRPO, and often inflates response length.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Using the student's own GRPO checkpoint as teacher, OPD recovers that checkpoint's math accuracy with 50x fewer distillation FLOPs.",
                  "Separate GRPO specialists merged by multi-teacher OPD match each expert; distillation adds 5.2% of specialist FLOPs on 2 domains and 8.0% on 4, and the total is 42.0% fewer FLOPs than joint GRPO on 2 domains.",
                  "Failure cases: external-teacher OPD on 4 domains collapsed to 0% math and 0% code; on code, GRPO hit 46.4% at 0.6 EFLOP while OPD with a 32B teacher peaked at 28.7% at 68.7 EFLOP.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Do not default to distilling from a bigger outside teacher. Train domain specialists with GRPO and consolidate with multi-teacher OPD, and track response length and late-training collapse.",
                ],
              },
            ],
            source: { label: "arXiv 2611.08453", url: "https://arxiv.org/abs/2611.08453" },
          },
          {
            title: "Multi-turn agent RL mostly buys error recovery; train with random turn budgets or lose to the base model at tight budgets",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Introduces Pass@(K,T), success over K samples and T interaction turns, and finds multi-turn agentic RL gains shrink as the turn budget tightens. Most of the gain is recovering from errors and staying stable over long horizons, not better single-step decisions.",
                  "Setup: Qwen3-4B and 8B with GRPO, GiGPO and PPO on FrozenLake (70 turns), DeepCoder-MT (10), BFCL-v3 (24) and InterCode-SQL (10).",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "FrozenLake Pass@8 at 25% of the turn budget, Qwen3-4B: base 30.3, GRPO trained at full budget 28.7, BudgetMix 37.6. Qwen3-8B: 34.0, 31.9, 40.8.",
                  "Four-task average, Qwen3-4B: base 34.8, GRPO 39.5, BudgetMix 44.3. Qwen3-8B: 39.9, 45.5, 50.6.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Evaluate agents at the turn budget you will deploy with, and randomize the turn budget during RL (BudgetMix) instead of always training at the maximum.",
                ],
              },
            ],
            source: { label: "arXiv 2611.06483", url: "https://arxiv.org/abs/2611.06483" },
          },
          {
            title: "CoRD: mix teacher tokens into OPD rollouts with speculative-decoding coupling, +0.9 to 2.0 pass@1",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "OPD students never visit states the teacher would reach. CoRD samples rollouts from a geometric interpolation of student and teacher using the maximal coupling from speculative decoding.",
                  "Where the two agree the student token is kept; elsewhere a token is drawn from the part of the teacher distribution the student underweights, and substitutions fade as the student learns.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Six Qwen3 and Qwen3.5 students from 0.6B to 4B on five math benchmarks: pass@1 up 0.9 to 2.0 points and pass@8 up 1.2 to 3.4 points over OPD at equal steps and data.",
                  "A 4B student reached in 16 steps a gap closure OPD had not reached in 80.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If OPD plateaus, this plugs into existing speculative-decoding accept and resample code.",
                ],
              },
            ],
            source: { label: "arXiv 2611.07959", url: "https://arxiv.org/abs/2611.07959" },
          },
        ],
      },
      {
        header: "// AGENTIC SYSTEMS AND EVAL",
        intro: "Three ways to get more out of agent RL: share KV state between branches, re-roll failed groups under other scaffolds, and build environments from real tool traces.",
        items: [
          {
            title: "Octopus: multi-agent RL that forks KV pages instead of passing text summaries, 3.3x training throughput",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "One backbone serves every agent thread; threads share KV pages through an on-GPU DAG with fork, read_thread, wait_threads, rewind and commit, and branches are zero-copy forks.",
                  "On hybrid models, KV is mounted only into attention layers, skipping Gated DeltaNet and Mamba-2 layers; this cuts off-task hijacking from 57.9% to 2.7% while keeping 92.2% of full-text mutual information.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Qwen3.5-4B trained with packed DAG-GRPO and leave-one-branch-out credit over a BM25 corpus: 49.6% on BrowseComp-Plus, 17.5 points over single-agent GRPO at 143K context and 12.5 over text-summary multi-agent RL; 51.2% on OpenResearcher.",
                  "Training throughput 3.3x higher and peak KV memory 2.8x lower.",
                ],
              },
            ],
            source: { label: "arXiv 2611.06956", url: "https://arxiv.org/abs/2611.06956" },
          },
          {
            title: "Harness-S: when every GRPO rollout fails, re-roll under sibling scaffolds; the policy still runs on the base harness",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Keeps a fixed pool of sibling harnesses, each evolved toward a different repair direction, and a Top-k router. Only when all rollouts under the base harness fail do sibling rollouts replace the failed group in the RL update.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Pass@3 under the base harness, Harness-S vs GRPO, Qwen3.5-4B: AppWorld 67.56 vs 60.31, SWE-Gym 38.75 vs 24.38, DBBench 73.33 vs 66.67.",
                  "Qwen3.5-9B: AppWorld 72.52 vs 64.89, SWE-Gym 40.00 vs 28.13, DBBench 76.33 vs 69.67. Mean of 3 runs, 8 rollouts per rescue group.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "All-fail groups give GRPO zero signal; rescuing them with alternative scaffolds is cheaper than more samples. Rollout overhead is in an appendix that was not verified.",
                ],
              },
            ],
            source: { label: "arXiv 2611.04277", url: "https://arxiv.org/abs/2611.04277" },
          },
          {
            title: "ToolSpace: agent environments built from real MCP traces lift Qwen3.6-35B-A3B from 23.0 to 43.2 across seven tool benchmarks",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Extracts data, state and retry dependencies between tool calls from real MCP traces with deterministic rules, synthesizes a database only for state-changing tools, replays recorded outputs for query tools, and keeps tasks only if they replay from the initial state.",
                  "Harder Pro versions of AutomationBench and tau3-Bench Banking drop seven frontier models by up to 38.2 points.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Seven long-horizon tool benchmarks, average: Qwen3.6-35B-A3B 23.0 to 41.0 with SFT data, 43.2 with RL; GLM-5.2 44.6 to 56.6.",
                  "Ablation: dependency edges confirmed by execution beat edges judged by an LLM. Marked work in progress.",
                ],
              },
            ],
            source: { label: "arXiv 2611.05036", url: "https://arxiv.org/abs/2611.05036" },
          },
        ],
      },
      {
        header: "// TRAINING SYSTEMS",
        intro: "Kernel alignment that removes train and rollout mismatch in async RL, and a silent gradient overflow in hybrid and SSM checkpoints.",
        items: [
          {
            title: "REINFORCE Zero: batch-invariant vLLM kernels make async RL logprobs match exactly, 2.40x training-step throughput",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Aligns rollout and learner kernels (VLLM_BATCH_INVARIANT=1) so the same weights and tokens give identical logprobs, then trains plain REINFORCE with group-mean baselines and token-level importance sampling, no clipping, filtering or value model.",
                  "Async REINFORCE Zero took 68.55 h for 12K updates on 16 GPUs vs 164.77 h for synchronous training with aligned kernels.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "With aligned kernels the importance-weight divergence peaks at 1.50x its median; with standard kernels it peaks at 442.54x despite IS, and the median rollout-to-learner KL rises 83.33x from the first to the last 1,000 updates.",
                  "The team found ten sources of batch variance; one example is hipBLASLt picking a different tile at 4,096 vs 4,097 rows.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Alignment costs about 6.8% per step on OSWorld (944.25 s vs 884.17 s for standard kernels with a sequence gate).",
                  "On MI355X, DeepSeek-V4-Flash serving-throughput loss from alignment fell from 62 to 66% to 7.4 to 10.1%, and Kimi K3.1 RL step time went from about 2,300 s to 1,350 s.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-11-06-zero-mismatch-async-rl" },
          },
          {
            title: "Near-zero token embeddings in about half of untied gated and hybrid checkpoints can overflow your gradient norm",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Across 291 open-weight repos, about 52.6% of untied gated or hybrid checkpoints (Mamba, Gated DeltaNet, xLSTM) have input embeddings with near-zero norm; no weight-tied model does.",
                  "These tokens inflate input-embedding gradients, which can explode across layers; under FP32 global-norm clipping the norm overflows to infinity and the step is discarded. A Telugu continual-pretraining run lost about 20% of steps this way.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Before continual pretraining or fine-tuning a hybrid or SSM checkpoint, check input-embedding norms and count non-finite grad-norm steps.",
                  "Fixes: GroupClip clips input-embedding gradients separately for released checkpoints; GateFloor keeps the SiLU gate positive at zero input for new pretraining, with comparable perplexity up to 370M.",
                ],
              },
            ],
            source: { label: "arXiv 2611.04449", url: "https://arxiv.org/abs/2611.04449" },
          },
        ],
      },
      {
        header: "// INFERENCE, QUANTIZATION AND SERVING",
        intro: "A vLLM release with real breaking changes, stable-ABI wheels that decouple vLLM from torch upgrades, and 2-bit inference that streams precision from host memory.",
        items: [
          {
            title: "vLLM v0.33.0: CUDA 13.0 only, Medusa removed, 503 while paused, and a transformers cap below 5.21",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Tagged Nov 2 with 927 commits from 389 contributors. Built on torch 2.14.0, torchvision 0.29.0 and Triton 3.8.0, pins flashinfer-python 0.7.2.post1.",
                  "Spec decode: an XPress refiner for block-diffusion drafters such as DFlash and DSpark, and FLy, an opt-in lossy verification policy with 1.04 to 1.31x decode throughput on MI355X and B300.",
                  "Quoted gains: DeepSeek-V4.1-Flash with DSpark on GB300 from 1,373 to 3,390 output tok/s, and 39 to 48% lower mean TTFT at 100k input on 8x B200.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Wheels and images are CUDA 13.0 only; CUDA 12.9 wheels and -cu129 images are no longer published.",
                  "Medusa, the MLP speculator and the legacy Ray compiled-graph executor are removed. Requests sent while generation is paused now get HTTP 503. The NIXL connector needs NIXL 1.5 or later.",
                  "The wheel requires transformers at least 5.16.1 and below 5.21.0, while 5.21 to 5.22.2 are already out, so an unpinned transformers upgrade will conflict.",
                  "--ir-op-priority is deprecated for removal in v0.34; the LM Format Enforcer backend becomes opt-in in v0.34 and is removed in v0.35.",
                ],
              },
            ],
            source: { label: "PyPI vLLM 0.33.0", url: "https://pypi.org/project/vllm/0.33.0/" },
          },
          {
            title: "vLLM CUDA wheels are now LibTorch stable-ABI: upgrade torch without rebuilding vLLM",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "As of v0.33.0 vLLM publishes LibTorch ABI-stable CUDA wheels. torch-abi-audit went from UNSTABLE with min torch 2.11.0 across 10 extensions to STABLE, min torch 2.13.0, CPython abi3, across 13 extensions.",
                  "Demo: built on PyTorch 2.14.1+cu132, then upgraded to 2.15.0+cu132 without rebuilding vLLM.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "The TORCH_TARGET_VERSION build flag fails the build if unstable headers are included. Per-extension minimums: _qutlass_C needs torch 2.13.0; the FA2, FA3 and deepselect extensions need 2.10.0.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "No stable SymInt yet, so meta functions and autograd move to Python, and the shim adds host overhead that can matter in eager mode with very fast kernels.",
                  "ABI stability does not cover the minimum CUDA version or third-party dependencies. CPU and ROCm builds come later.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-11-06-stable-abi-cuda" },
          },
          {
            title: "StrataFlux: stream extra precision from host RAM and SSD, Qwen3-8B 2-bit AIME from 11.0% to 47.1% at the same GPU memory",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Treats the memory hierarchy as part of the quantization format: low-bit weights and KV live on the GPU, and residual precision streams from host RAM and SSD to recover accuracy. Covers 2 to 4-bit weights and 2 to 3-bit KV on discrete GPUs and unified-memory platforms.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Llama-3.1-8B-Instruct at 2-bit on an RTX 5090: WikiText-2 perplexity 9.46 to 8.40 at 95.4% of throughput.",
                  "Qwen3-8B with 2-bit weights and KV: AIME 2024 and 2025 from 11.0% to 47.1% at the same GPU memory.",
                  "At 128K context, W3 and KV2 match vLLM AWQ 4-bit plus 8-bit KV at about half the GPU memory.",
                ],
              },
            ],
            source: { label: "arXiv 2611.08363", url: "https://arxiv.org/abs/2611.08363" },
          },
        ],
      },
      {
        header: "// FOUNDATION MODELS AND APIS",
        intro: "A 2.8T open-weight MoE you can actually serve, and a stateful Claude API beta with sharp edges.",
        items: [
          {
            title: "Kimi K3.1 Pro open weights: 2.8T total, 104B active, MXFP4 QAT, 1M context, with a $20M hosting threshold",
            parts: [
              {
                label: "New release",
                bullets: [
                  "moonshotai/Kimi-K3.1-Pro weights posted Nov 2 (API launched Oct 23): 896 experts with 16 routed and 2 shared, 93 layers (69 KDA plus 24 Gated DSA attention), MoonViT-V2 vision encoder, 1,048,576-token context.",
                  "Weights are MXFP4 with MXFP8 activations, trained quantization-aware.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Moonshot's numbers, K3.1 Pro vs Opus 5.5 vs GPT-6 Astra: Terminal-Bench 4.0 65.7, 66.4, 58.2; DeepSWE v1.1 75.5, 74.2, 74.1; HLE-Full with tools 70.0, 67.7, 57.2; GPQA-Diamond 94.2, 93.9, 96.1.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "Kimi K3.1 Pro License: offering it as a service needs a separate agreement once you and affiliates exceed $20M revenue over 12 months; products over 100M MAU or $20M monthly revenue must display Kimi K3.1-Pro in the UI. Internal use is exempt.",
                ],
              },
              {
                label: "Deployment profile",
                bullets: [
                  "vLLM day-0 (Nov 4): --tool-call-parser kimi_k3 --reasoning-parser kimi_k3, DSpark preview with acceptance length 4.597 on GSM8K, about 3.0x decode at batch 1 on 8x GB300.",
                  "KV per token per GPU is 16,992 B in FP8 vs 10,080 B with NVFP4 latent plus MXFP4 index keys. DCP8 trades TPOT (11.48 vs 9.35 ms at 32K) for capacity; AMD needs VLLM_ROCM_USE_AITER=1.",
                ],
              },
            ],
            source: { label: "Hugging Face model card", url: "https://huggingface.co/moonshotai/Kimi-K3.1-Pro" },
          },
          {
            title: "Claude API message threads (beta): send only new turns, but change model or tools and you get a 400",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Beta header message-threads-2026-08-12 on every request. Create with thread type create and the full conversation; continue with thread type continue and previous_message_id, sending only new messages.",
                  "Threads expire 5 minutes after the last request (404 thread_not_found means resend everything as a new create), and each response id can be continued only once.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Sending system or tools on a continue, even null, is a 400. Changing model, tool_choice, thinking, mcp_servers, context_management, output_config, top-level cache_control or the beta header set is a 400 thread_fingerprint_mismatch.",
                  "No pricing or rate-limit change and no automatic caching: keep a top-level cache_control, max 4 breakpoints. Not eligible for ZDR or HIPAA, and incompatible with Message Batches and token counting.",
                ],
              },
            ],
            source: { label: "Claude API docs", url: "https://platform.claude.com/docs/en/build-with-claude/message-threads" },
          },
        ],
      },
    ],
    watching: [
      { text: "Whether vLLM v0.34 ships without the MRV1 runner (already gone from main) and with Mistral Large 4 upstreamed into a tagged release.", source: { label: "vLLM issue #47172", url: "https://github.com/vllm-project/vllm/issues/47172" } },
      { text: "Gemini 4 Argon pricing doubles on Dec 1, from $2 and $10 to $4 and $20 per Mtok on the Standard tier.", source: { label: "Gemini API pricing", url: "https://aistudio.google.com/docs/pricing" } },
      { text: "Anthropic removes Opus 4.8 fast mode on Nov 30, after which speed set to fast returns errors.", source: { label: "Claude release notes", url: "https://platform.claude.com/docs/en/release-notes/overview" } },
    ],
  },
  {
    date: "2026-11-01",
    range: "October 26 to November 1, 2026",
    tldr: [
      "Watchlist: Mistral Large 4 weights shipped about Oct 29 under a modified-MIT license with a Model-as-a-Service carve-out (see Update below). SGLang v0.5.23 (Oct 30) now pins FlashInfer 0.7.2, while vLLM's latest release is still v0.32.0 on 0.7.0.post1 and only vLLM main pins 0.7.2.post1. MRV2 sequence parallelism is still unchecked and the MRV1 runner is still in the tree. The Gemini deep-research preview shutdown is still unconfirmed on the changelog.",
      "What outcome RL buys: across 20 public RL models, 82% of the pass@1 change at 4k to 8k token budgets is just finishing before the budget runs out, and new problems solved add at most 2.1 points. S3AC shows a critic recipe that beats a modern GRPO variant from 1.5B to 397B.",
      "Cloudflare disclosed that SGLang prefill/decode disaggregation served stale KV pages across users for 155 over-length requests; upgrade to SGLang v0.5.22+ and check KV pool size against advertised context on every node.",
      "PyTorch 2.15 makes the rewritten NCCL backend the default nccl (TORCH_DIST_USE_NCCL2=0 or nccl-legacy to roll back), changes FSDP2 grad dtype behavior when reduce_dtype=None, and drops Python 3.10.",
      "Cheap compression wins: WISD self-distills against a pruned or quantized copy of the model for +5.5 pp with no labels, ThinkBit fits Qwen3-14B in 3.74 GB at 94.8 MATH-500, and top-k channel selection reads 17.8% of expert weights at 98.1% accuracy. GPT-6.1 Terra lands at $1 and $5 per Mtok.",
    ],
    sections: [
      {
        header: "// POST-TRAINING, RL AND AGENT DATA",
        intro: "Where outcome RL gains actually come from, a critic recipe that scales, self-distillation without a stronger teacher, and web environments built from real URLs.",
        items: [
          {
            title: "What outcome RL buys: 82% of the pass@1 change at 4k to 8k budgets is finishing on time",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Compares 20 public RL models (1.5B to 32B) with the thinking models they started from on math and physics at fixed token budgets, splitting each pass@1 change into finishing, reliability and reach.",
                  "At 4k and 8k budgets, 82% of the change is finishing, meaning the model answers before the budget runs out; with more tokens the base closes most of that gap itself.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Reach, problems the RL model solves that the base misses on all 8 samples minus the reverse, adds at most 2.1 points on any of the four datasets.",
                  "Of 144 physics problems only the RL model solved, 3.5% held up on resampling or re-reading, and 9 of 10 human-confirmed new RL solution steps already appeared in base samples.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Report pass@1 at several token budgets and log truncation rate next to accuracy, or a length-control win will look like a capability gain.",
                ],
              },
            ],
            source: { label: "arXiv 2610.34894", url: "https://arxiv.org/abs/2610.34894" },
          },
          {
            title: "S3AC: a critic recipe that beats GRPO-X from 1.5B to 397B and keeps improving on one rollout per prompt",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "An actor-critic method for long chain-of-thought RLVR where the critic supplies per-token advantages and per-prompt baselines in place of group baselines. It beats a modern GRPO variant (GRPO-X) on dense and MoE models from 1.5B to 397B.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Targets two critic failure modes on long traces: too few trajectories of varied length, and a freshly initialized value head dominating early gradients.",
                  "Difficulty-Aware Prompt Sampling (DAPS) uses the critic baseline plus each prompt's outcome history to pick prompts before generation, with no offline difficulty labels.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "DAPS-style pre-generation filtering is the liftable part if your GRPO runs waste rollouts on always-solved or never-solved prompts.",
                  "At 35B S3AC keeps improving with a single rollout per prompt while the critic-free baselines decline after early gains.",
                ],
              },
            ],
            source: { label: "arXiv 2610.35518", url: "https://arxiv.org/abs/2610.35518" },
          },
          {
            title: "WISD: self-distill against a quantized or pruned copy of yourself, +5.5 pp with no labels",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Weakening-Induced On-Policy Self-Distillation builds a weaker copy of the model by low-bit quantization or magnitude pruning and trains on the difference, so it needs only unlabeled prompts.",
                  "Average gains on math and coding reasoning: +4.0 pp with quantization as the weakener, +5.5 pp with pruning.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Qwen3.5-4B with pruning: HMMT 2025 57.7% to 70.5%, LiveCodeBench v6 39.1% to 56.7%.",
                  "Qwen3.6-35B-A3B with quantization: HMMT 2025 68.5% to 74.6%, LiveCodeBench v6 61.8% to 69.5%.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "With prompts but no verifier or stronger teacher, this is a cheap post-RL step; the weakened model is a quant or prune you can make in minutes. The paper is marked work in progress.",
                ],
              },
            ],
            source: { label: "arXiv 2610.38681", url: "https://arxiv.org/abs/2610.38681" },
          },
          {
            title: "WebAnything rebuilds 244 resettable web environments from real URLs; 5,856 trajectories add 13.3 pp on WebArena-Verified",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "A fully automated pipeline turns real URLs into executable, resettable training environments: an Explorer-Builder captures page structure, resources and interaction results, and a separate verifier triggers repairs or re-captures.",
                  "Output: 244 sites across 14 domains and 53 categories, with 12,984 executed and accepted tasks.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Blind fidelity audit vs the human-assisted WebHarbor mirrors: 12 wins, 2 ties, 0 losses on three metrics.",
                  "Qwen3.5-9B fine-tuned on 5,856 trajectories: +9.9 pp on REAL, +6.32 pp Odysseys-Easy task average, +13.33 pp WebArena-Verified overall.",
                ],
              },
            ],
            source: { label: "arXiv 2610.37786", url: "https://arxiv.org/abs/2610.37786" },
          },
        ],
      },
      {
        header: "// TRAINING SYSTEMS",
        intro: "A one-line MTP loss fix and a PyTorch release that changes NCCL and FSDP2 defaults under you.",
        items: [
          {
            title: "Soft-MTP: drop the noisy residual of the MTP gradient and keep only the KL term",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "The MTP cross-entropy gradient splits exactly into a KL self-distillation term, pulling each MTP head toward the model's own next-token distribution, and a low-SNR residual that interferes with both NTP and MTP and gets worse with scale.",
                  "Soft-MTP backpropagates only the KL part: a one-line change for DeepSeek-style and Meta-style MTP, with no extra parameters and no measurable overhead.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "With a shared linear output head, the KL gradient is recovered exactly from cross-entropy gradients by straight-through routing, so no vocab-sized logit matrices are needed and fused CE kernels still work.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "At 167M to 1.2B it beats standard MTP at every scale on NTP perplexity, speculative decoding speed and zero-shot accuracy. If you pretrain MTP heads for spec decode, this is a cheap ablation.",
                ],
              },
            ],
            source: { label: "arXiv 2610.38331", url: "https://arxiv.org/abs/2610.38331" },
          },
          {
            title: "PyTorch 2.15: the rewritten NCCL backend becomes nccl, FSDP2 grad dtypes change, Python 3.10 dropped",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Every job using nccl now runs on the rewritten backend (previewed as nccl2 in 2.14), which creates communicators eagerly and adds a flight recorder that dumps state on hangs.",
                  "FSDP2 can keep router gates and norms in fp32, set per-parameter gradient dtype, and capture full gradient accumulation in one CUDA graph.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Roll back with TORCH_DIST_USE_NCCL2=0 or backend name nccl-legacy. FSDP2 now separates sharded and unsharded gradient dtypes, which changes default behavior when reduce_dtype=None (PR #194434).",
                  "Python 3.10 is gone; 3.11 to 3.15 are supported, including free-threaded 3.14t and 3.15t. ROCm wheels no longer bundle ROCm libraries.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "The default wheel moves to CUDA 13.2, with CUDA 13.4 wheels alongside that add experimental Rubin support.",
                  "Rerun a multi-node smoke test and a mixed-precision FSDP2 loss comparison before upgrading training images; no speedup figure is given for the NCCL rewrite.",
                ],
              },
            ],
            source: { label: "PyTorch blog", url: "https://pytorch.org/blog/pytorch-2-15-release-blog/" },
          },
        ],
      },
      {
        header: "// INFERENCE, QUANTIZATION AND SERVING",
        intro: "Faster MoE decoding at batch one, a 2-bit format judged on reasoning, day-0 Mistral Large 4 serving numbers, and a KV cache leak post-mortem.",
        items: [
          {
            title: "Cloudflare post-mortem: SGLang P/D disaggregation served stale KV pages across users on over-length prompts",
            parts: [
              {
                label: "What happened",
                bullets: [
                  "GLM-5.3 on Workers AI advertised a 1,048,576-token context but its prefill KV pool held only 681,280 tokens, because SGLang sizes the pool from leftover GPU memory. 155 responses to longer prompts, from Aug 27 to Sep 9, could contain data from other users' requests.",
                  "A rejected over-length request got a 1-token placeholder; the admission check used finished(), which is False for rejected requests, so prefill sent 1 KV page while decode had reserved 8 and attended over stale ones. The client got HTTP 200. KV pages are not zeroed between requests.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Upgrade to SGLang v0.5.22 or later. After any change to weights, quantization, parallelism or memory settings, check KV pool size against context length in every prefill and decode node's startup log.",
                  "Turn on --disaggregation-enable-kv-checksum and --kv-canary where your architecture supports them, and confirm in logs that requests are actually verified. Tests that check only status codes would not have caught this.",
                ],
              },
            ],
            source: { label: "Cloudflare blog", url: "https://blog.cloudflare.com/kv-cache-exposure-remediation/" },
          },
          {
            title: "MoE channel selection: drop calibrated thresholds for top-k; the new reader is 1.6 to 1.9x faster than vLLM at batch 1",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Calibrated thresholds do not control how many weights a selector reads: Prox, calibrated for an 18% budget, read 12.9%. Per-token top-k needs no calibration data and matched or beat thresholding in 40 of 43 comparisons, including all 23 generation tasks.",
                  "Calibrated thresholds caused repetition-loop collapse on Gemma 4; top-k avoids it.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "A calibration-free reader screens channels with a ternary sketch of the model's own weights and recovers skipped channels with a low-rank map.",
                  "Keeps 98.1% of full accuracy reading 17.8% of routed-expert weights across three MoE models; Triton kernels run MoE blocks 1.60 to 1.90x faster than optimized vLLM at batch 1 and up to 2.69x at larger batches.",
                ],
              },
            ],
            source: { label: "arXiv 2610.37386", url: "https://arxiv.org/abs/2610.37386" },
          },
          {
            title: "ThinkBit: scalar 2-bit quantization judged on reasoning, Qwen3-14B in 3.74 GB at 94.8 MATH-500",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Argues that 2-bit methods judged on perplexity and multiple choice hide reasoning damage. ThinkBit is strictly scalar, an integer codeword times a bf16 group scale, so it stays kernel-friendly.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "A sensitivity metric assigns each layer to ternary, 2-bit or 3-bit; Gumbel-softmax codeword search runs block by block; scales are recalibrated with a KD loss on frozen codewords; a short QAT stage follows, and a paired reasoning test picks the checkpoint.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Qwen3-1.7B: 46.7 MATH-500 after recalibration vs 30.0 for EfficientQAT on the same data, 73.0 after QAT on reasoning traces, at 0.52 GB.",
                  "Qwen3-14B at 3.74 GB scores 94.8 on MATH-500 vs 97.5 for the 29.5 GB bf16 model.",
                ],
              },
            ],
            source: { label: "arXiv 2610.34886", url: "https://arxiv.org/abs/2610.34886" },
          },
          {
            title: "vLLM day-0 Mistral Large 4: NVFP4 on 4 Blackwell GPUs, DSpark spec decode up to 2.2x, and a host KV offload crash flag",
            parts: [
              {
                label: "Deployment profile",
                bullets: [
                  "FP8 runs at TP8. NVFP4 runs on 4 Blackwell GPUs at TP4, holds about 1.5x the KV cache, decodes 1.08 to 1.19x faster than FP8 at TP8, and stays within 2.1 points of FP8 on every evaluated task. Model runner V2 only; image vllm/vllm-openai:mistral-large-4.",
                  "KV is 47,136 bytes per token, with only 63 of 72 layers holding KV. DCP8 raises KV capacity from 2.38M to 18.88M tokens on FP8 but decodes 16 to 28% slower than TP8.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "DSpark at TP8, concurrency 1: TPOT 8.84 to 3.50 ms on FP8 (acceptance length 2.90), output throughput 1.9 to 2.2x. At T=1.5, set draft_sample_method to probabilistic.",
                  "On AMD MI350X the Quark MXFP4 checkpoint is about 578 GB and fits on four 288 GB GPUs; VLLM_FP8_MOE_REQUANT=mxfp4 raises output throughput 22 to 71%.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "With HiSparse host KV offload on single-node TP, set VLLM_FLASHINFER_ALLREDUCE_BACKEND=trtllm; the default FlashInfer all-reduce can crash with a CUDA launch failure once KV spills to host (vllm#64327). DCP requires the FP8 KV cache.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-10-29-mistral-large-4" },
          },
        ],
      },
      {
        header: "// FOUNDATION MODELS AND APIS",
        intro: "Mistral Large 4 weights are out, OpenAI shipped a cheaper GPT-6.1 tier, and Gemini turned on request storage by default for new projects.",
        items: [
          {
            title: "Update: Mistral Large 4 open weights shipped, 1T total, FP8 and NVFP4 checkpoints, modified-MIT license with a MaaS carve-out",
            parts: [
              {
                label: "New release",
                bullets: [
                  "mistralai/Mistral-Large-4-1T-A52B: about 1T total parameters, 128 routed experts (4 active) plus 1 shared, 1M context, text and image input. The card gives about 49B active, 52B counting embeddings and output layers. Base weights are FP8 with a BF16 DSpark draft head.",
                  "A separate NVFP4 checkpoint targets Blackwell, and GGUF builds from ggml-org and Unsloth cover llama.cpp.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "License: Mistral Ecosystem Open-Weight, a modified MIT allowing commercial use and fine-tuning; running a Model-as-a-Service business needs a separate commercial license.",
                  "API: $0.70 per Mtok input, $0.07 cached, $2.10 output, below the $1.36 and $4.18 quoted at the Oct 6 preview. Mistral reports Terminal-Bench 4.0 at 41%, up from 28% in preview.",
                ],
              },
              {
                label: "Deployment profile",
                bullets: [
                  "vLLM needs --tool-call-parser mistral, --reasoning-parser mistral and --enable-auto-tool-choice at TP8; in SGLang, omitting --max-running-requests falls back to 48. Recommended sampling is temperature 1.0, top_p 0.95.",
                  "In vLLM, max_completion_tokens counts reasoning tokens too. The Transformers path needs an install from main.",
                ],
              },
            ],
            source: { label: "Hugging Face model card", url: "https://huggingface.co/mistralai/Mistral-Large-4-1T-A52B" },
          },
          {
            title: "GPT-6.1 Terra: $1 in and $5 out, 1.05M context, six reasoning-effort levels, tools only via Responses",
            parts: [
              {
                label: "New release",
                bullets: [
                  "gpt-6.1-terra (Oct 26) is on v1/responses and v1/chat/completions, pitched for visual reasoning, computer use and writing. Knowledge cutoff Jun 1, 2026.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "Per Mtok: $1.00 input, $0.05 cached input, $5.00 output; cache writes $1.25 for 30-minute or $2.50 for 12-hour retention.",
                  "1,050,000-token context, 128,000 max output, reasoning effort none, low, medium (default), high, xhigh or max. No free tier.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Tool calling requires the Responses API, so Chat Completions integrations that use tools must migrate before switching.",
                ],
              },
            ],
            source: { label: "OpenAI model docs", url: "https://developers.openai.com/api/docs/models/gpt-6.1-terra" },
          },
          {
            title: "Gemini API: new paid projects store generateContent requests by default, with 55-day retention",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Paid-tier projects created on or after Oct 26, 2026 log generateContent, streamGenerateContent and batchGenerateContent by default (store=true), including calls through the OpenAI compatibility endpoints. Existing projects keep their setting.",
                  "Logs hold the full prompt, response and prior-turn context and expire after 55 days by default (7, 14, 28 or 55 configurable); logs saved to a dataset never expire.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Opt out per request with store=false (google-genai 2.33.0+ or @google/genai 2.31.0+) or in AI Studio Logs settings, and audit any new project that handles sensitive data.",
                  "Same week: Computer Use went GA on the Interactions and GenerateContent APIs (Oct 30), and a gemini-api CLI entered beta (Oct 27).",
                ],
              },
            ],
            source: { label: "Gemini API changelog", url: "https://ai.google.dev/gemini-api/docs/changelog" },
          },
        ],
      },
    ],
    watching: [
      { text: "Whether vLLM v0.33 ships FlashInfer 0.7.2.post1 (already on main) and drops the --disable-cascade-attn flag as announced, and whether MRV2 sequence parallelism lands or MRV1 is removed.", source: { label: "vLLM issue #47172", url: "https://github.com/vllm-project/vllm/issues/47172" } },
      { text: "Whether Mistral Large 4 support lands in tagged vLLM and SGLang releases rather than only the mistral-large-4 Docker images.", source: { label: "Mistral Large 4 model card", url: "https://huggingface.co/mistralai/Mistral-Large-4-1T-A52B" } },
      { text: "Gemini 4 Argon's introductory pricing ends Nov 30; from Dec 1 it doubles to $4 input and $20 output per Mtok.", source: { label: "Gemini API docs", url: "https://ai.google.dev/gemini-api/docs/latest-model" } },
    ],
  },
  {
    date: "2026-10-25",
    range: "October 19 to October 25, 2026",
    tldr: [
      "Watchlist: no new vLLM or SGLang release this week; SGLang's v0.5.22 GitHub release page went up Oct 19 (PyPI Oct 16) on FlashInfer 0.7.1, vLLM v0.32.0 stays on 0.7.0.post1, and FlashInfer shipped v0.7.2.post1 on Oct 23 with Rubin FP8 MoE. MRV2 sequence parallelism is still unchecked. Mistral Large 4 weights are still not out. The Gemini deep-research-pro-preview-12-2025 shutdown date (Oct 23) passed with no changelog confirmation.",
      "Agentic RL credit: Self-Credit turns the policy's own citations of earlier turns into dense credit, +37.0 points on BrowseComp-Plus for Qwen3 8B, and a survey finds only 37 of 1,598 RL method papers ever reached one of seven open-source RL frameworks.",
      "Agent context: letting the agent drop old tool responses from its KV cache beats summarization by 1.7 points at 27.7% lower cost, and plain reranked RAG over raw history beats agentic memory systems in 6 of 7 settings.",
      "vLLM: the Humming kernel library (--moe-backend humming) runs MoE W4A16 about 2x faster than Marlin on H200 and about 5x on B300; Elastic EP rescales DeepSeek V4 Pro from 16 to 20 GPUs with 0.82 s of pause, vs 197 s for a restart.",
      "PyTorch: TorchTPU runs eager PyTorch on TPU with model.to('tpu') plus a vllm-torchtpu plugin, and TorchTitan's TitanRL gets bitwise-identical trainer and vLLM logprobs. OpenAI added a 12-hour prompt cache (writes at 2.5x input) and took the Decisions API GA with 400 questions per request.",
    ],
    sections: [
      {
        header: "// POST-TRAINING AND RL",
        intro: "Credit assignment for agentic RL, where the reflective 'wait' style really comes from, and which RL papers ever reach the frameworks you train with.",
        items: [
          {
            title: "Self-Credit turns the policy's own citations into dense credit for agentic RL, +37 points on BrowseComp-Plus",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "An end-to-end agentic RLVR method in which the policy writes summaries that cite the earlier turns holding key evidence; those citations become self-generated credit.",
                  "On BrowseComp-Plus it gains 37.0 points over the base on Qwen3 8B and 36.2 on Qwen3 32B, beating the strongest agentic RL baselines by 8.5 and 5.6 points. It also leads by 4.9 on GAIA and 4.7 on xBench-DeepSearch.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Intra-group rescaling compares cited actions across successful and failed rollouts of the same prompt, dropping unwarranted credit and boosting credit for critical actions.",
                  "Advantage reweighting then scales the advantages of cited turns; rescaling on failed rollouts matters at every model scale.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "For GRPO-style agentic RL with sparse outcome rewards, this densifies credit from your existing rollout groups with no critic or PRM.",
                ],
              },
            ],
            source: { label: "arXiv 2610.28388", url: "https://arxiv.org/abs/2610.28388" },
          },
          {
            title: "The 'wait' token comes from data, not RL, and KL-free GRPO does not amplify it",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Using label-free measures on sampled outputs, zero-RL rarely creates the 'wait' marker. On bases lacking it, RL still improves MATH-500 accuracy while the marker stays nearly absent.",
                  "The marker mostly arrives through training data, such as OLMo-3 mid-training and SFT on reasoning traces.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Where the base already uses it, some RL-Zero recipes amplify it while KL-free GRPO does not; RL after SFT barely changes it, and the authors' GRPO recipe erases a marker seeded by SFT.",
                  "LLM-as-a-judge revision metrics can reverse human-labelled trends.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Stop using 'wait' frequency or judge-scored self-revision as a proxy for RL-induced reasoning; track accuracy directly. If you want the reflective style, it is a mid-training or SFT data choice.",
                ],
              },
            ],
            source: { label: "arXiv 2610.30882", url: "https://arxiv.org/abs/2610.30882" },
          },
          {
            title: "Only 37 of 1,598 RL post-training method papers reached any of seven open-source frameworks",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Traces commit histories of seven open-source RL post-training frameworks against 6,939 screened arXiv papers from Jan 2025 to Jun 2026: 37 of 1,598 general RL method papers were included.",
                  "Inclusions within 180 days stayed at 5 to 7 per quarter while quarterly cohorts grew from 72 to 386 papers.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Included papers more often trained 30B+ policies (41% vs 10%) and more often just changed a coefficient, clip, mask or weight in the existing loss (29% vs 9%); code release was equally common in both groups.",
                  "Over nine in ten never-included methods have no issue or PR naming them.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Small loss edits validated at 30B+ are the RL tweaks likely to land as a config flag; anything else means maintaining a fork. The authors release a tracker linking training failures to framework implementations.",
                ],
              },
            ],
            source: { label: "arXiv 2610.28027", url: "https://arxiv.org/abs/2610.28027" },
          },
        ],
      },
      {
        header: "// AGENTIC SYSTEMS AND EVAL",
        intro: "Two results that argue for simpler agent context management: let the agent prune its own KV cache, and benchmark memory systems against plain RAG.",
        items: [
          {
            title: "Cache engineering: letting agents drop KV entries beats summarization by 1.7 points at 27.7% lower cost",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Agents manage their active KV cache directly: drop entries from future attention and adjust position encodings of retained keys, with no trajectory rewrite or re-prefill.",
                  "A rolling drop of old tool responses improved average benchmark scores by 1.7 points and cut average cost 27.7% vs threshold-triggered summarization.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "The AKV serving engine hides the resulting history dependence behind a stateless, API-compatible interface, reaching up to 1.2x output throughput and 1.5x P95 latency speedup.",
                  "Recursively self-improved cache policies cut cost a further 7.1% over expert-designed ones.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Before adding a summarizer for long tool outputs, try rolling-dropping old tool responses; summarization re-prefills and costs more.",
                ],
              },
            ],
            source: { label: "arXiv 2610.28577", url: "https://arxiv.org/abs/2610.28577" },
          },
          {
            title: "Reranked RAG over raw conversation history beats agentic memory systems in 6 of 7 settings",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Raw-RAG (dense retrieval plus reranking over raw history, fed to a reader LLM) ranks first in six of seven benchmark and model settings across LoCoMo, LongMemEval, MEME and MemoryAgentBench.",
                  "It beats the strongest agentic memory system compared by 0.13 to 5.53 points.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Raw-RAG's higher coverage of the necessary evidence outweighs its lower utilization of it.",
                  "Giving full access to transformed memory stores does not close the gap, so the loss happens at memory-write time.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Make reranked raw-history RAG the required baseline before shipping summarized or graph memory.",
                ],
              },
            ],
            source: { label: "arXiv 2610.30755", url: "https://arxiv.org/abs/2610.30755" },
          },
        ],
      },
      {
        header: "// INFERENCE AND SERVING",
        intro: "Prefill pruning, sparse decode attention, a new quantized kernel backend in vLLM, and near-zero-downtime expert-parallel scaling.",
        items: [
          {
            title: "TokenGate: learned prefill token pruning gives 1.4x to 11.3x faster TTFT with no accuracy loss",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Drop-in learnable token pruning for already-trained models: 1.4x to 11.3x faster TTFT and 1.5x to 3.4x lower peak prefill memory with no accuracy degradation.",
                  "Against the best prior token pruning: up to 6.4x faster prefill and 2x lower peak memory.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "MoE-inspired token-gated attention reweights attention logits by token importance scores, getting around the non-differentiable top-K.",
                  "Works on standard (Qwen3) and hybrid-attention (Qwen3.5) models at an adaptation cost comparable to PEFT.",
                ],
              },
            ],
            source: { label: "arXiv 2610.26754", url: "https://arxiv.org/abs/2610.26754" },
          },
          {
            title: "Stratified Sparse Attention holds up at 50x sparsity and decodes 2.96x faster than FlashInfer at 1M context",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "SSA attends deterministically to high-scoring tokens and samples the rest via proxy scores with inclusion-probability correction, generalizing top-k, top-p and hybrid schemes.",
                  "RULER-HARD on Ministral-3-8B at 50x sparsity: 84.2% vs 81.8% at 32K and 69.3% vs 63.8% at 128K against the strongest practical baseline, recovering 94% and 85% of dense.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Beats baselines at matched sparsity on RULER, LongBench, LOFT and AIME across five models from 3B to 27B.",
                  "CUDA kernels give up to 2.96x decode speedup over FlashInfer at 1M context; code at github.com/skylight-org/SSA-Paper-Code.",
                ],
              },
            ],
            source: { label: "arXiv 2610.28441", url: "https://arxiv.org/abs/2610.28441" },
          },
          {
            title: "vLLM Humming: one flag swaps Marlin for a quantized kernel library that is 2x to 5x faster on MoE",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Humming (Ant Group and the vLLM community) has shipped with vLLM CUDA installs since 0.29.0. Enable with --linear-backend humming and --moe-backend humming, or --quantization humming for formats such as GPTQ INT3.",
                  "Covers WnA16 (INT1 to INT4, FP4 to FP8), W8A8, W4A8, W4A4 and MXFP4, MXINT4, NVFP4, MXFP8 on SM75 and newer, including SM100/103 and SM120/121.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "MoE W4A16 vs Marlin: about 2x on H20 and H200 for MXFP4 at medium to large batch, about 5x on B300 for MXINT4 and NVFP4; dense W4A16 about 2x on large-batch H200.",
                  "DeepSeek-V4.1-Flash on 8x H20 at TP8, Marlin W4A16 to Humming W4A8: throughput up 14% to 43%, mean TTFT down 25% to 32%; at concurrency 64, 442.37 to 633.94 tok/s output.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "None stated. The two Blackwell-only formats (float4e0m3, float8e3m4) are not supported on Rubin.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-10-21-humming" },
          },
          {
            title: "vLLM Elastic EP rescales DeepSeek V4 Pro from 16 to 20 GPUs with 0.82 s of serving pause",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Background preparation for Elastic EP reconfiguration, CUDA graph reuse across scale-up and scale-down, and NIXL EP, a communication library that adds or removes ranks in place.",
                  "In the latest vLLM and NIXL pip releases; the usage example is the cuda_graphs_heavy_nixl_ep case in tests/distributed/test_elastic_ep.py, with no CLI flags documented.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "On GB200 (TP1, DP and EP 16 and 20), downtime for 16 to 20 GPUs fell from 99.62 s blocking to 0.82 s, and 20 to 16 fell from 56.25 s to 1.96 s. A full engine restart for the same scale-up stopped serving for 197 s.",
                  "Joining workers warm up and capture graphs while masking remote EP peers; a short commit then switches topology, and async EPLB redistributes experts afterwards.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-10-19-elastic-ep-near-zero-downtime" },
          },
        ],
      },
      {
        header: "// TRAINING SYSTEMS AND HARDWARE",
        intro: "PyTorch gets a native TPU backend with a matching vLLM plugin, and TorchTitan ships an RL stack with bitwise-identical logprobs.",
        items: [
          {
            title: "TorchTPU: eager PyTorch on TPU via model.to('tpu'), plus a vllm-torchtpu plugin for serving",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Google and Meta's TorchTPU runs PyTorch directly, not through JAX: change the device string to 'tpu', use backend 'tpu_dist' for distributed, and torch.compile(model, backend='tpu') for whole-graph StableHLO.",
                  "vllm-torchtpu (Python 3.12 on Cloud TPU VMs) is an out-of-tree platform plugin; v7x Ironwood is CI-tested on every PR, v6e, v5e and v5p are experimental. Set VLLM_XLA_CACHE_PATH to avoid recompiling at each startup.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "TORCH_TPU_DEFER_AND_FUSE=1 is said to be 50% or more faster than default Strict eager mode. 4,821 of 4,917 top HF models pass (98%), with 97% numerical parity vs GPU.",
                  "Qwen3 MoE 235B in TorchTitan: 2,236 TPS per TensorCore at 28.8% MFU on 1,024 chips.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "About 450 ATen ops (no FlexAttention yet), torch.compile forces dynamic=False, one process per TPU device so RL colocation does not work out of the box, and default 'skinny' collectives can cost 30% to 40% end to end.",
                ],
              },
            ],
            source: { label: "PyTorch blog", url: "https://pytorch.org/blog/introducing-torchtpu/" },
          },
          {
            title: "TorchTitan TitanRL: bitwise-identical trainer and vLLM logprobs, and checkpoint blocking from 841 ms to 34 ms",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "TitanRL uses one model definition across pretraining, post-training and inside vLLM; batch-invariant mode gives bitwise-identical logprobs between trainer and generator in supported on-policy configs.",
                  "Validated on SWE-Rebench with Qwen3.5-35B-A3B at 64K context on 40 GB300, stable over hundreds of steps.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "DeepSeek-V3 671B MXFP8 on GB300: 5,324 TPS per GPU at 256 GPUs and 5,263 at 512, with loss matching Megatron.",
                  "FlexShard cuts Muon optimizer time by up to 79% vs FSDP-only on DSv3 at 256 H100s, and blockwise FP8 all-gathers improve Llama 3 405B step time by up to 20%.",
                  "New torch_checkpointing on 512 H100s: trainer blocking 841.2 to 34.1 ms on average, checkpoint write 384.4 to 13.1 s.",
                ],
              },
            ],
            source: { label: "PyTorch blog", url: "https://pytorch.org/blog/torchtitan-update-new-sota-models-performance-at-scale-titanrl/" },
          },
        ],
      },
      {
        header: "// FOUNDATION MODELS AND APIS",
        intro: "Two OpenAI API changes that move cost for agent and classification workloads.",
        items: [
          {
            title: "OpenAI adds a 12-hour prompt cache TTL: writes cost 2.5x input, reads unchanged",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Set prompt_cache_options.ttl to '12h' on v1/responses (GPT-5.6 and later); the default stays '30m' and unsupported values return 400. prompt_cache_breakpoint.ttl lets shared tools and instructions sit at 12h while session context stays at 30m.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "12h writes cost 2.5x uncached input vs 1.25x for 30m; reads are 0.1x input (0.05x for GPT-6.1 Sol and Terra) for both.",
                  "Minimum prefix is 1,024 input tokens, and upgrading an existing 30m prefix to 12h is a fresh 12h write with no credit.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Older models keep prompt_cache_retention with in_memory or 24h, so do not mix the two parameters across model families.",
                ],
              },
            ],
            source: { label: "OpenAI prompt caching guide", url: "https://developers.openai.com/api/docs/guides/prompt-caching" },
          },
          {
            title: "Update: OpenAI's Decisions API goes GA with 400 questions per request and cacheable shared input",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "v1/decisions on gpt-6-luna is generally available as of Oct 22, and the per-request question limit doubled from 200 in beta to 400.",
                  "Shared input can now be prompt-cached, images can go into individual question instructions, and structured data can be passed with input_json.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "For scoring one document against many criteria, caching the shared input plus the 400-question limit cuts calls and input cost per decision. Accuracy claims for decision models are still vendor-run, so label your own cases before switching.",
                ],
              },
            ],
            source: { label: "OpenAI API changelog", url: "https://developers.openai.com/api/docs/changelog" },
          },
        ],
      },
    ],
    watching: [
      { text: "Whether vLLM ships a release on FlashInfer 0.7.2 or later; FlashInfer v0.7.2.post1 (Oct 23) adds Rubin FP8 MoE.", source: { label: "FlashInfer v0.7.2.post1", url: "https://github.com/flashinfer-ai/flashinfer/releases/tag/v0.7.2.post1" } },
      { text: "Whether Mistral Large 4 weights ship by Oct 31 as promised, and under what license.", source: { label: "Mistral AI", url: "https://mistral.ai/news/mistral-large-4" } },
      { text: "Whether MRV2 sequence parallelism lands; it is still unchecked on the tracking issue.", source: { label: "vLLM issue #47172", url: "https://github.com/vllm-project/vllm/issues/47172" } },
    ],
  },
  {
    date: "2026-10-18",
    range: "October 12 to October 18, 2026",
    tldr: [
      "Watchlist: SGLang v0.5.22 reached PyPI on Oct 16 pinned to FlashInfer 0.7.1, the first engine release on it, while vLLM v0.32.0 (Oct 18) still pins 0.7.0.post1 and FlashInfer v0.7.2 went out Oct 15. MRV2 sequence parallelism is still unchecked on issue #47172, and v0.32.0 makes MRV2 the default only on ROCm without removing MRV1. Mistral Large 4 weights have not shipped yet. OpenAI wired its Decisions API into GPT-Live on Oct 15.",
      "Train and inference mismatch, solved by force: vLLM and NVIDIA run the training forward pass through vLLM's own kernels and hold logprob KL at exactly 0; the baseline DeepSeek-V4-Flash GRPO run drifted to KL 29.9 in 100 steps at a cost of about 9% rollout throughput.",
      "RL objectives: a log-odds value head (TPPO) gives PPO +7.0 and +8.4 points on Qwen3 math, proximal KL beats GRPO in all 7 stale-rollout matchups, and 10 agentic self-distillation methods rerun over 12,124 H800-hours fail to consistently beat GRPO.",
      "vLLM v0.32.0 breaks things: Python 3.11 minimum, CORS closed by default, max_tokens no longer reserved from context, cascade attention removed. Two NIXL modes cut P/D TTFT by about 3x under load (push) and up to 3.3x on multi-turn (bidirectional).",
      "Gemini 4 Argon went GA at $2 and $10 per Mtok until Nov 30, then $4 and $20, ignores sampling params and drops explicit caching. Meta released Muse Spark Open, 816B total and 42B active, with day-0 vLLM and SGLang support.",
    ],
    sections: [
      {
        header: "// POST-TRAINING AND RL",
        intro: "This week's RL work removes the train and inference mismatch outright, repairs the critic and the off-policy correction, and checks whether the extra machinery beats GRPO at all.",
        items: [
          {
            title: "vLLM and NVIDIA hold train and inference KL at exactly 0 for MoE RL, and the baseline collapses without it",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "The training forward pass calls vLLM's inference kernels through custom autograd.Function wrappers, so the rollout logprob and the recomputed old logprob are bitwise equal. Acceptance requires max, mean and std of the logprob difference and the k3 KL to all be exactly 0.",
                  "Integrated into verl (PR #7688) with an agent skill named train-inference-consistency (gates C0 to C10). The recipe rejects TP above 1 at startup and requires 1 update per step.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "FP8 linear and expert GEMMs use DeepGEMM in batch-invariant mode, the router gate is one FP32-output GEMM at every batch size, and SiLU(gate) times up runs in FP32 and is rounded once to BF16.",
                  "FP8 KV decode is routed through the prefill path into a BF16 workspace, and Top-K ties break on a 64-bit score plus position key. FULL_AND_PIECEWISE CUDA graphs gave 16409 tok/s versus 10423 for PIECEWISE.",
                ],
              },
              {
                label: "Impact",
                bullets: [
                  "DeepSeek-V4-Flash GRPO on 32 GB200: baseline KL rose from 2e-3 to 29.9 over 100 steps while the consistent run stayed at 0, at 91.3% of baseline rollout throughput.",
                  "Nemotron-3.5 30B-A3B agentic RL on SWE-bench Pro: the consistent run went 0.56 to 0.59 while the baseline fell to 0.22 as entropy rose from 0.05 to 2.6. Baselines were untuned and used no TIS or MIS, so compare against your own correction first.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-10-14-train-inference-consistency" },
          },
          {
            title: "TPPO: a summed log-odds value head lifts PPO by 7 to 8 points on Qwen3 math",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Tracking-Value PPO argues that standard critics fail to track how value changes along a reasoning trace when reward is only terminal, and models successive prefix values as additive updates in log-odds space.",
                  "The value logit is the sum of position-wise scalar outputs, trained with terminal-outcome supervision on the reconstructed values.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Beats PPO on aggregate math by 7.0 points on Qwen3-4B-Base and 8.4 points on Qwen3-8B-Base, with better OOD generalization.",
                  "Gains also hold on Qwen3-4B, Qwen2.5-Math-1.5B, Qwen3.5-9B, countdown and scientific coding. Code is at github.com/LINs-lab/TPPO.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If you keep a critic for RLVR, swap in a summed log-odds value head before giving up on the critic for GRPO.",
                ],
              },
            ],
            source: { label: "arXiv 2610.16794", url: "https://arxiv.org/abs/2610.16794" },
          },
          {
            title: "Proximal KL replaces PPO clipping for stale rollouts and beats GRPO in all 7 off-policy matchups",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Keeps one token-wise importance weight against the behavior policy and drops the clip. Each token's advantage is reduced by a future KL cost summed over a window of clipped log-ratios against a frozen proximal reference that is refreshed periodically.",
                  "The proximal reference is decoupled from the behavior policy, and no value or Q function is fitted.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Across 7 matched off-policy settings (periodic refresh, controlled staleness, response reuse) on Qwen3-1.7B and Qwen3-4B, it beats GRPO on micro-averaged accuracy over 8 math benchmarks by up to 2.58%. On-policy the two are comparable.",
                  "Token-wise weighting beat sequence-level and unweighted controls in ablations.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If async rollouts or minibatch reuse make your GRPO data stale, this is a drop-in loss to test. Expect nothing in strictly on-policy runs.",
                ],
              },
            ],
            source: { label: "arXiv 2610.18738", url: "https://arxiv.org/abs/2610.18738" },
          },
          {
            title: "Instruction-following verifier rewards get hacked; CALIF adds a reference-policy likelihood bonus",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Some leading models get full credit on verifiable instruction-following benchmarks with very little substantive content, and released checkpoints trained on these verifiers satisfy more constraints but give worse responses after RL.",
                  "CALIF adds a calibrated likelihood bonus from the frozen reference policy, conditioned only on the request, to the verifier reward. No judge or reward model is needed.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "From 1.7B to 8B, in reasoning and non-reasoning modes, it improves IFBench constraint satisfaction while keeping response quality near or above pre-RL levels.",
                  "Beats the base policies in 40 of 45 model and metric comparisons on 3 rubric-based IF benchmarks.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If you train on constraint checkers alone, score response quality separately; a rising constraint pass rate can hide content collapse.",
                ],
              },
            ],
            source: { label: "arXiv 2610.19525", url: "https://arxiv.org/abs/2610.19525" },
          },
          {
            title: "Reality check: 10 agentic self-distillation methods, 12,124 H800-hours, none consistently beats GRPO",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Reruns 10 representative self-distillation methods against GRPO on ALFWorld, ScienceWorld, Search-QA and WebShop at 3 model sizes: 132 training runs, 12,124.4 recorded H800 GPU-hours, 8 rollout seeds per evaluation.",
                  "Gains over GRPO are narrow, strong final scores can hide unstable training, and extra training cost does not reliably buy performance.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Before adopting an OPD or self-distillation add-on for agent RL, rerun GRPO under your own conditions and compare training curves and GPU-hours, not published baseline numbers.",
                ],
              },
            ],
            source: { label: "arXiv 2610.19789", url: "https://arxiv.org/abs/2610.19789" },
          },
        ],
      },
      {
        header: "// INFERENCE, KV CACHE AND QUANTIZATION",
        intro: "A vLLM release with real breaking changes, two NIXL disaggregation modes, and hard numbers on when a remote KV tier loses to recompute.",
        items: [
          {
            title: "vLLM v0.32.0: Python 3.11 minimum, CORS closed by default, max_tokens no longer reserved from context",
            parts: [
              {
                label: "Breaking changes",
                bullets: [
                  "Python 3.10 is dropped. Default CORS origins went from all to none, so browser clients now need --allowed-origins. transformers is pinned to >=5.16.1,<5.20.0.",
                  "max_tokens is now an upper bound on output instead of being reserved from the context window. Cascade attention is removed (--disable-cascade-attn only warns until v0.33.0), and the torch.compile SP and AsyncTP passes are gone.",
                ],
              },
              {
                label: "What shipped",
                bullets: [
                  "NVFP4 KV cache now runs on SM8x, SM90 and SM12x. GLM-5.x defaults to FP8 KV on SM100: half the KV memory per rank and 2.3 to 5.5% more throughput at a 7 to 11% TTFT cost.",
                  "Model Runner V2 gains a GPU n-gram speculator and Elastic EP and is the default on ROCm. New --tool-call-parser hf and --reasoning-parser hf read the checkpoint's response_template.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "With --api-server-count above 1, short requests gained 43 to 85% req/s on Qwen3-0.6B. JSON schemas nested deeper than 64 levels now return a 400.",
                  "Audit browser-facing deployments and any client that relied on max_tokens reserving context before upgrading.",
                ],
              },
            ],
            source: { label: "vLLM v0.32.0", url: "https://github.com/vllm-project/vllm/releases/tag/v0.32.0" },
          },
          {
            title: "NIXL push connector: about 3x lower TTFT for P/D disaggregation under load",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "NixlPushConnector: decode reserves and registers KV blocks before prefill finishes, then prefill writes KV straight into decode memory with a NIXL WRITE over RDMA, from a background thread off the model loop.",
                  "Set NixlPushConnector on both prefill and decode (do not mix with pull) and use disagg_proxy_pushconnector_demo.py. Needs vLLM 0.29.0+ and NIXL 1.4.1 with the libfabric/EFA backend.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Qwen3-32B 1P1D on 2x p5en.48xlarge (H200, 3.2 Tb/s EFA) at 8 QPS and 16k input: TTFT about 1,744 ms with pull vs about 540 ms with push, TPOT about 10.4 ms vs about 7 ms. At light load and short prompts they are nearly identical.",
                  "Push picks the decode instance before prefill, so you lose load-aware routing after prefill and cannot combine it with bidirectional transfer.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-10-14-nixl-push-connector" },
          },
          {
            title: "Bidirectional KV transfer: decode sends multi-turn KV back to prefill, up to 3.3x lower TTFT",
            parts: [
              {
                label: "How it works",
                bullets: [
                  "Decode keeps prompt and response KV after generation and returns its metadata in the final stream chunk. On the next turn a router keyed on conversation_id lets prefill NIXL READ that KV and compute only the suffix.",
                  "Flags: bidirectional_kv_xfer true on both sides, NixlConnector with LIBFABRIC. decoder_kv_blocks_ttl defaults to 480 s and is not renewed; kv_recompute_threshold defaults to 64 tokens.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "TTFT: Qwen3-32B at 24k went 778 to 460 ms, GLM-5-FP8 at 20k went 2,334 to 702 ms. The transfer itself adds about 30 to 130 ms.",
                  "The repro needs vllm==0.29.0, nixl==1.4.1 and PR #40186. The fixed 480 s TTL matters for agent sessions with long tool pauses.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-10-12-bidirectional-kvxfer-multiturn-agentic-workload" },
          },
          {
            title: "A remote KV tier made context-parallel prefill p99 worse until sharded: 83 s down to 0.67 s",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "GLM-5.3 FP8 MLA on 8x B300 with PCP8 and LMCache plus Valkey: the remote tier left median TTFT flat but pushed 16k p99 from 3.96 s to 17.3 s. A remote hit took 0.88 s vs 0.31 s to recompute.",
                  "Cost model: break-even bandwidth 2.53 GB/s and a fixed per-hit cost of about 0.33 s, so hits on prompts under about 17k tokens cannot beat recompute.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Shard the MLA KV store across PCP ranks, partition the remote tier by rank (6.3x GET bandwidth, to 10.76 GB/s) and load asynchronously. On the hit-heavy stream p99 fell from 83.32 s to 0.67 s and prefill throughput rose 14%.",
                  "Do not route short prompts to a remote KV tier; benchmark recompute first.",
                ],
              },
            ],
            source: { label: "arXiv 2610.21500", url: "https://arxiv.org/abs/2610.21500" },
          },
          {
            title: "PN-Mix: a 2.26-bit key cache that picks channels by query-key pair norm",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Error in RoPE channel pairs with a large query-key pair-norm product drives most attention-logit perturbation, while existing methods rank channels on key statistics only.",
                  "PN-Mix gives those pairs higher precision, identified once at prefill and reused through decode.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "On reasoning, code and AIME, a 2.26-bit average matches or beats prior methods at 2.32 to 2.39 bits.",
                  "Degrades gracefully down to 1.5 bits while baselines drop sharply below 2.25 bits, which matters for long-output reasoning where KV bandwidth dominates.",
                ],
              },
            ],
            source: { label: "arXiv 2610.19605", url: "https://arxiv.org/abs/2610.19605" },
          },
        ],
      },
      {
        header: "// FOUNDATION MODELS AND APIS",
        intro: "A frontier API went GA with migration traps, and a large open-weight MoE landed with day-0 engine support.",
        items: [
          {
            title: "Gemini 4 Argon GA: sampling params ignored, no explicit caching, raise max_output_tokens",
            parts: [
              {
                label: "New release",
                bullets: [
                  "gemini-4-argon is GA on the paid tier with a 1,048,576-token window shared by input, thinking and output. thinking_level is low, medium (default) or high.",
                  "Outputs over 64K need background: true and max_output_tokens above 65,536; generation comes in hops of up to 64K and you must join every model_output step.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "Introductory pricing through Nov 30, 2026: $2 input and $10 output per Mtok, thinking included; from Dec 1, $4 and $20. Cached input $0.10, then $0.20. No free tier.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "temperature, top_p and top_k are ignored, and explicit caching (cachedContents, caches.create) is not supported.",
                  "Google advises raising any max_output_tokens below 32K to at least 32,768, setting HTTP timeouts to 15 minutes or more or using background mode, and using previous_interaction_id for multi-turn.",
                ],
              },
            ],
            source: { label: "Gemini API docs", url: "https://ai.google.dev/gemini-api/docs/latest-model" },
          },
          {
            title: "Meta's Muse Spark Open: 816B total, 42B active, 1M context, open weights with TorchTitan RL support",
            parts: [
              {
                label: "New release",
                bullets: [
                  "816B total and 42B active parameters, 1M-token context, native image, audio, video, document and text input, reasoning tuned for agentic coding. Shares its base with Muse Spark 1.3.",
                  "Weights at huggingface.co/meta-models/Muse-Spark-open-816B-A42B under the Muse Model License; read it before commercial use.",
                ],
              },
              {
                label: "Deployment profile",
                bullets: [
                  "Day-0 support on vLLM and SGLang. Helion kernels (RoPE, RMSNorm, quantization) run 1.03 to 3.95x faster than custom CUDA and CuTe DSL kernels on GB300, and add 3% end-to-end throughput on MI350.",
                  "TorchTitan ships a model definition with multi-turn SFT, LoRA and TitanRL. The post gives no quality benchmarks and no quantized checkpoints.",
                ],
              },
            ],
            source: { label: "PyTorch blog", url: "https://pytorch.org/blog/muse-spark-open/" },
          },
        ],
      },
      {
        header: "// TRAINING SYSTEMS",
        intro: "Data order that stays fixed when the GPU count changes.",
        items: [
          {
            title: "Zephon for TorchTitan: bit-identical global batches when you resume on a different GPU count",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "DatologyAI's Zephon tokenizes, packs, shuffles and mixes inside the training job and splits data into a fixed number of logical lanes rather than per-rank shards. torchtitan-zephon replaces the default loader and saves its state in the checkpoint.",
                  "A 1B model checkpointed on 16 GPUs and resumed on 8, 32 and 64 reproduced global batches exactly (SHA-256 per step), with a few MiB of loader state.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Training to 20B tokens on 8 to 64 GPUs, the standard loader's DCLM Core v1 varied by up to 0.82 points across GPU counts, vs 0.05 with Zephon.",
                  "Pick the lane count up front as a common multiple of your expected DP sizes (32 lanes covers 8, 16 and 32 GPUs). Losses stay close but not bitwise identical, since reduction order still depends on GPU count.",
                ],
              },
            ],
            source: { label: "PyTorch blog", url: "https://pytorch.org/blog/bringing-elastically-deterministic-data-loading-to-torchtitan-with-zephon/" },
          },
        ],
      },
    ],
    watching: [
      { text: "Whether vLLM moves off FlashInfer 0.7.0.post1 now that SGLang v0.5.22 ships 0.7.1 and FlashInfer v0.7.2 is out (Oct 15).", source: { label: "FlashInfer v0.7.2", url: "https://github.com/flashinfer-ai/flashinfer/releases/tag/v0.7.2" } },
      { text: "Whether MRV2 sequence parallelism lands and MRV1 is removed; v0.32.0 made MRV2 the default only on ROCm.", source: { label: "vLLM issue #47172", url: "https://github.com/vllm-project/vllm/issues/47172" } },
      { text: "Whether Mistral Large 4 weights ship by the end of October as promised, and under what license.", source: { label: "Mistral AI", url: "https://mistral.ai/news/mistral-large-4" } },
    ],
  },
  {
    date: "2026-10-11",
    range: "October 5 to October 11, 2026",
    tldr: [
      "Watchlist: vLLM v0.31.0 (Oct 5) finally ships FlashInfer 0.7.0.post1, and FlashInfer v0.7.1 went stable on Oct 9, though neither vLLM nor SGLang pins it yet. SGLang has no release after v0.5.21, but its main branch now pins 0.7.0.post1. MRV2 sequence parallelism is still unchecked on tracking issue #47172, while v0.31.0 brings draft-model spec decode and custom logits processors to MRV2. Decision models: OpenAI's Decisions API went to public beta, and the first outside comparison found Clef's lead over Jev not statistically significant.",
      "RL infrastructure: NVIDIA's NeMo-DCR refits a 1T policy across regions in 150s instead of 87.5 minutes by shipping only the weights that changed, bit-exact; LoGRA trains a 27B model with RL on one 8-GPU node where dense Adam runs out of memory.",
      "FP4 RL got two fixes for sampler and learner disagreeing: TRIAGE reweights the updates that amplify the mismatch (up to 2.3x rollout throughput vs BF16), and TRACE lets rollout-side FP4 rounding steer training-side quantization (up to 5.4x rollout speedup on MoE).",
      "Claude Haiku 5.5 costs $0.10 input and $0.50 output per Mtok with 1M context, but its tokenizer counts about 30% more tokens than Haiku 4.5 and sampling parameters must be omitted. Mistral Large 4 previews a 1T total, 52B active MoE with weights promised by end of October.",
      "Serving: vLLM v0.31.0 adds a weight-cache daemon for fast restarts and makes per-request multimodal kwargs opt-in; vLLM reports DeepSeek-V4.1-Flash at 5.3x its day-0 throughput; llama.cpp v0.6.0 adds an extended batch API and W4A4 matmul and bumps its session file version.",
      "Eval gotchas: pinned Gemini model strings now silently route to newer models (3.7 Flash to 3.8 Flash); SafeActBench finds tool agents at 95%+ static accuracy but 52% or less interactive success; CheckerBench's best agent writes a working vulnerability checker 45.33% of the time.",
    ],
    sections: [
      {
        header: "// POST-TRAINING AND RL",
        intro: "Most of this week's RL work is infrastructure: shipping weights to rollout fleets, fitting RL on one node, and making FP4 rollouts safe to learn from.",
        items: [
          {
            title: "NeMo-DCR: bit-exact delta refit moves a 1T policy across regions in 150 seconds",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "NVIDIA (arXiv 2610.08430, Oct 6) targets refit, the step that pushes every policy update from the training cluster to a separate rollout cluster. A full 1T-parameter checkpoint takes 87.5 minutes to move between two AWS regions.",
                  "At 3% and 5% change rates, refits run 12 to 40x faster than a transport-only full-checkpoint reference across 30B to 1T models; a 1T relay-tree refit at 3% takes 150s.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "In BF16 training about 1% of weights change their stored values per step, so only changed values are sent, and receivers end up bit-identical to a dense refit.",
                  "Fixed affine mappings project changes into the checkpoint's canonical coordinates and travel as compressible XOR masks; changes the mapping misses go as overwrites, applied in place, and the serving runtime's own loader places the weights.",
                  "Partial writes are retried and a joint commit binds each policy to its baseline for the next delta, recovery that earlier sparse-refit systems lacked. Payloads stream through object storage or a relay tree, with no cross-cluster collective.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "If your rollout fleet sits in another region or cloud, weight sync stops setting RL iteration speed, and the result is exact, not lossy.",
                  "Code is in NeMo RL PR #2444, with a refit guide in the NeMo RL nightly docs.",
                  "The 12 to 40x is against a transport-only reference; measure against whatever NCCL or object-store refit you run today.",
                ],
              },
            ],
            source: { label: "arXiv 2610.08430", url: "https://arxiv.org/abs/2610.08430" },
          },
          {
            title: "LoGRA: low-rank gradient sketches fit 27B RL on one 8-GPU node",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "arXiv 2610.06647 (Oct 5; authors include Jan Kautz and Yi Dong) keeps the useful learning signal of RL post-training in low-rank gradient sketches.",
                  "Up to 45.7% lower average training memory on reasoning tasks with no loss in performance, and a 27B model trained stably for over 1,100 steps on a single 8-GPU node where dense Adam runs out of memory.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "The same compact sketches drive both the model update and policy synchronization to the rollout engine, so sync traffic shrinks along with optimizer memory.",
                  "Predicted-KL step control estimates how far the policy would move before each update and scales the step to match.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If RL on a mid-size model forces you onto multiple nodes only because of optimizer state, test this first. Code is in the Molt library on its logra branch.",
                  "Predicted-KL step control is separable from the sketches and worth trying as a stability guard on its own.",
                  "The abstract names no models or benchmarks beyond reasoning tasks, so validate on your own task mix.",
                ],
              },
            ],
            source: { label: "arXiv 2610.06647", url: "https://arxiv.org/abs/2610.06647" },
          },
          {
            title: "FP4 RL breaks where sampler and learner disagree: TRIAGE and TRACE fix it from opposite sides",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "TRIAGE (InfiX.ai, arXiv 2610.07043, Oct 5) keeps sampler and learner in native NVFP4 W4A4 and reaches full-precision-level scores on five math benchmarks with Qwen3-4B and Qwen3-30B-A3B, at up to 2.3x rollout throughput vs BF16.",
                  "TRACE (arXiv 2610.07767, Oct 6) reaches RL performance comparable to BF16 rollouts on four large MoE models with FP4 weights, activations and KV cache in rollout, up to 5.4x rollout speedup, and its final FP4 policy beats post-hoc FP4 quantization of a BF16-trained policy.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "TRIAGE: mismatch size alone does not predict risk; what matters is whether an update amplifies or contracts the existing learner and sampler gap. Early in native NVFP4 runs, negative-advantage, negative-gap updates dominate, and their tail tokens cluster in a few response segments before the mismatch spreads.",
                  "TRIAGE diagnoses at segment level, rebalances those updates selectively, and applies bounded repair to remaining severe mismatch. Only the objective changes.",
                  "TRACE: prior FP4 RL tuned training-side and rollout-side quantization separately. TRACE uses rollout-side FP4 outcomes to guide training-side rounding, caching only selected mantissa and scale information from deeper layers to limit overhead.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If an FP4 rollout run diverges, log the learner and sampler gap split by advantage sign, not just its magnitude.",
                  "TRIAGE is an objective change with code released (InfiXAI/TRIAGE); TRACE changes quantization-aware training and links no code yet.",
                ],
              },
            ],
            source: { label: "arXiv 2610.07043", url: "https://arxiv.org/abs/2610.07043" },
          },
          {
            title: "OPPD: distill power sampling into the weights, and it stacks on top of GRPO",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "USC (arXiv 2610.06804, Oct 5) distills power sampling, which raises sequence probability to an exponent above 1 and needs many scored candidates per query, into a single generation.",
                  "One OPPD generation beats 64-candidate power sampling by 2.4 on MATH500 and 3.5 on GSM8K, and gains up to 23.0 and 27.3 over the untrained model at the same temperature.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "The policy generates candidates inside a sequential Monte Carlo sampler, a frozen teacher's power distribution weights them, and the same weights drive a maximum-likelihood update.",
                  "A loss coefficient sets the sharpening exponent the model absorbs, 1.19 to 2.02, versus 1.14 for ordinary on-policy distillation.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Against GRPO with verified rewards on the same checkpoint and budget, without reference answers: +3.8 MATH500, +4.0 GSM8K, +5.4 AIME. Running OPPD after GRPO adds up to 9.3 more.",
                  "On an RLVR-trained model, where lowering temperature no longer helps, it still adds 4.4 on MATH500, and math-only training transfers up to 5.3 on HumanEval.",
                  "Useful when you lack a verifier or reference answers; code is released.",
                ],
              },
            ],
            source: { label: "arXiv 2610.06804", url: "https://arxiv.org/abs/2610.06804" },
          },
        ],
      },
      {
        header: "// INFERENCE AND SERVING",
        intro: "vLLM ships the FlashInfer it had been waiting on plus a fast-restart daemon, and llama.cpp tags a release that changes its batch API and session format.",
        items: [
          {
            title: "vLLM v0.31.0: a weight-cache daemon for fast restarts, FlashInfer 0.7.0.post1, and opt-in multimodal kwargs",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Oct 5, 717 commits from 307 contributors. vllm preload launches a weight-cache daemon that keeps post-quantized weights resident in GPU memory across engine restarts; experimental vllm snapshot uses CRIU to restore an initialized TP1 engine.",
                  "FlashMLA mega attention with the NVFP4 compressed KV cache is now the SM100 default for DeepSeek-V4.1-Flash.",
                  "MRV2 gains draft-model speculative decoding and custom logits processors; also new are a MoonEP all-to-all backend, prefill context parallelism with DP, and an NCCL weight-transfer backend for RL.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "--max-num-active-seqs caps running admission independently of max_num_seqs, and the waiting queue now favors requests that already hold KV blocks.",
                  "Prefix-cache keys are tagged by source and LoRA paths are part of the block hash.",
                  "Dependencies: FlashInfer 0.7.0.post1, Transformers 5.17.0, XGrammar 0.2.7.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Per-request mm_processor_kwargs and media_io_kwargs are rejected unless the server runs with --trust-request-mm-kwargs. Server-level kwargs and offline LLM use are unchanged.",
                  "tokenizer_mode=slow is removed, --enable-mamba-fine-grained-prefix-cache becomes --enable-mamba-shared-prefix-checkpoint, quantization=fp8 now redirects to fp8_per_tensor, and the AllSpark INT8 W8A16 backend is gone.",
                  "--enforce-eager now also disables JIT kernel warmup, and MRV1 with PP>1, async scheduling and structured output is rejected at startup.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "If you restart engines for config changes or rolling deploys, preload removes the reload and requantize step. Test it before relying on it in autoscaling.",
                  "Clients that send multimodal processor kwargs per request will fail after the upgrade; either trust them server-wide or move them into server config.",
                ],
              },
            ],
            source: { label: "vLLM v0.31.0", url: "https://github.com/vllm-project/vllm/releases/tag/v0.31.0" },
          },
          {
            title: "DeepSeek-V4.1-Flash on vLLM: 5.3x the day-0 throughput, and where it came from",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "vLLM blog (Oct 7, Inferact and the vLLM team): 1.9x faster at low concurrency and 5.3x throughput under a 150 tok/s per-user constraint, both versus day-0 support.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "NVFP4 compressed KV is 45% smaller than the prior FP8 KV, about 890 bytes per token for global KV, while sliding-window KV stays FP8 over the last 128 positions in 40 layers; the MegaAttention kernel adds 1.45x.",
                  "Fused kernels: Mega-mHC 1.14 to 1.51x over TileLang on GB200, Mega-Gate 1.18 to 1.31x, and sparse MQA logits on GB300 1.2x at 8K tokens and 14 to 23x at 512K.",
                  "SWA bounded replay with CUDA graphs cuts TTFT about 30% and is on by default, toggled with --[no-]swa-bounded-replay.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Recipes: TP4 with FlashInfer attention for low latency, DEP2 for throughput, on GB200 and GB300. GSM8K and GPQA stay within about 1.5 standard errors of reference.",
                  "Re-benchmark V4.1-Flash on v0.31.0 before sizing capacity from day-0 numbers.",
                  "The 512K sparse MQA speedup matters most for agent workloads that run very long contexts.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-10-07-deepseek-v41-flash" },
          },
          {
            title: "llama.cpp v0.6.0: extended batch API, W4A4 matmul, and a session format bump",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Oct 5 (build b11429). A new llama_batch_ext API with llama_process() handles mixed token and embedding batches, including MTP and deepstack state embeddings.",
                  "MTP speculative decoding for Qwen4Exp, about 1.5x decode on DGX Spark; Metal mat-mul kernels up to about 3x faster on Apple GPUs.",
                  "New models include GLM-5.3-Flash, the Clef decision model, Ling 3.0 VL and LFM2.5-Encoder; the server adds a /v1/systemone endpoint for decision models.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Quantization: a new llama_prec_policy and a model-driven W4A4 (NVFP4 and MXFP4) mul_mat path, plus a CPU tiled k-quant mul_mat.",
                  "Backends: Metal tensor-API flash attention for F16 KV, Vulkan sparse flash attention for quantized K and V, ggml v0.26.0, and Windows ARM64 MSVC builds.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "LLAMA_SESSION_VERSION goes to 11 and LLAMA_STATE_SEQ_VERSION to 4, so saved session and sequence-state files from older builds are affected.",
                  "mtmd_get_memory_usage() now returns an mtmd_memory_usage struct.",
                  "Follow-up b11435 (Oct 6) fixes a k-pool scatter data race, so pin past it if you build from tags.",
                ],
              },
            ],
            source: { label: "llama.cpp v0.6.0", url: "https://github.com/ggml-org/llama.cpp/releases/tag/v0.6.0" },
          },
        ],
      },
      {
        header: "// FOUNDATION MODELS AND APIS",
        intro: "A very cheap Haiku with new tokenizer math, a 1T open-weight MoE without weights yet, decision APIs going public, and model strings that no longer mean what they say.",
        items: [
          {
            title: "Claude Haiku 5.5: $0.10 and $0.50 with 1M context, but count your tokens again",
            parts: [
              {
                label: "New release",
                bullets: [
                  "Oct 7, model ID claude-haiku-5-5, on the Claude API, Bedrock, Google Cloud, Microsoft Foundry and Claude Platform on AWS. 1M context, 128K max output, 300K through the Batch API beta.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "Prompts up to 100K tokens: $0.10 input, $0.50 output, $0.01 cache read, and $0.125 or $0.20 for 5-minute or 1-hour cache writes per Mtok.",
                  "Over 100K tokens: $0.50 input, $2.50 output, $0.05 cache read. Batch is 50% off.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Omit temperature, top_p and top_k; listed values return a 400.",
                  "It uses the newer tokenizer, so the same text counts about 30% more tokens than on Haiku 4.5. Recompute cost and context budgets.",
                  "Adaptive thinking is on by default and set through effort; thinking blocks work only in the producing account or one linked to it; the minimum cacheable prompt is 512 tokens.",
                ],
              },
              {
                label: "Deployment profile",
                bullets: [
                  "Prompt-length price tiers make tokens past 100K five times the short-prompt rate, so the 100K boundary is worth designing RAG and agent context around.",
                  "The model page lists no capability benchmarks; evaluate against your current small model before switching.",
                ],
              },
            ],
            source: { label: "Claude docs", url: "https://platform.claude.com/docs/en/models/haiku-5-5/overview" },
          },
          {
            title: "Mistral Large 4 preview: 1T total, 52B active, weights promised by end of October",
            parts: [
              {
                label: "New release",
                bullets: [
                  "Oct 6: a hybrid instruct-and-reasoning MoE with multimodal input, 1T total and 52B active parameters, in preview on Mistral Studio. Mistral says weights come by the end of the month; license and context length are not stated.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "$1.36 input and $4.18 output per Mtok during the preview.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Runner not stated: DeepSWE v1.1 61.7%, SWE-Atlas-QnA 59.4%, Terminal-Bench 4 28.3%, Cybench 93% of 40 challenges, AutomationBench 59.9%.",
                  "Third party: Surge AI's blind human coding eval scores it 3.74 of 5, second of five behind Claude Opus 5 at 4.22; Lakera B3 says it resists 93.3% of attacks; Artificial Analysis places it top five on its Cyber Index.",
                ],
              },
              {
                label: "Deployment profile",
                bullets: [
                  "At 1T total parameters, self-hosting means multi-node or aggressive quantization once weights land; until then it is API-only.",
                  "Terminal-Bench 4 at 28.3% is low next to its other coding scores, so test agentic shell tasks specifically.",
                ],
              },
            ],
            source: { label: "Mistral AI", url: "https://mistral.ai/news/mistral-large-4" },
          },
          {
            title: "Update: decision models go public, cheaper and multimodal, and the first outside test is a wash",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "OpenAI's Decisions API entered public beta on Oct 6 at POST /v1/decisions on gpt-6-luna: predicate, choice and score questions, $0.10 per 1M input tokens with no output or cache charge, and images only as inline base64.",
                  "Cloudflare (Oct 9) added Clef-omni on Qwen3-Omni-30B-A3B (text, image, audio and video; about 130ms median for text), sped up Clef 1.7 to 2.0x, and cut hosted Clef-flash from $0.09 to $0.038 per Mtok while its hosted context drops from 64K to 24K.",
                  "Liquid AI released open d1-3B and d1-omni-600M decision models (Oct 7), quoting 8ms per decision on an RTX 4090.",
                ],
              },
              {
                label: "The evaluation worth reading",
                bullets: [
                  "construct.computer (Oct 5), which runs Jev in production, ran 117 synthetic cases three times each: Clef 92.3%, Jev 88.6%, Clef-flash 82.1%, with a 95% CI on the Clef lead of -1.1 to +8.8 points, so not significant.",
                  "Clef returned identical probabilities on repeat calls while Jev varied by up to 0.10; median REST latency from a laptop was 654ms for Clef, not the 209ms Cloudflare quotes.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "The category is real, but every accuracy claim is still vendor-run or vendor-adjacent. Label a few hundred cases from your own routing traffic before switching.",
                  "Hosted Clef-flash's new 24K context limit can break long-input classifiers that worked last week.",
                ],
              },
            ],
            source: { label: "Cloudflare blog", url: "https://blog.cloudflare.com/clef-faster-cheaper-multimodal/" },
          },
          {
            title: "The Gemini API now silently reroutes deprecated model strings",
            parts: [
              {
                label: "What changed",
                bullets: [
                  "Oct 8: gemini-3.7-flash is deprecated and all requests to it are automatically routed to gemini-3.8-flash; gemini-3.5-flash likewise routes to gemini-3.6-flash.",
                  "The deep-research-pro-preview-12-2025 agent shuts down Oct 23, 2026; move the agent parameter in interactions.create to deep-research-preview-04-2026.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "A pinned model string no longer guarantees the model. Eval baselines, regression suites and cost models recorded on those IDs changed under you on Oct 8.",
                  "Record the model version each response reports, not only the one you requested, and re-run baselines on the new targets.",
                ],
              },
            ],
            source: { label: "Gemini API changelog", url: "https://ai.google.dev/gemini-api/docs/changelog" },
          },
        ],
      },
      {
        header: "// AGENTIC SYSTEMS AND EVAL",
        intro: "Two benchmarks that score the work, not the answer: whether the evidence came before the action, and whether a checker separates vulnerable from fixed code.",
        items: [
          {
            title: "Tool agents act before they have the evidence, and static accuracy hides it",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "NUS (arXiv 2610.07753, Oct 6) names the evidence-to-action gap: an agent can reach the right outcome without first establishing the evidence that justified acting.",
                  "SafeActBench has 656 cases across 6 operational domains and 5 protocols, a provenance-bound Evidence Ledger and a deterministic trajectory evaluator, run on 10 model-harness configurations.",
                ],
              },
              {
                label: "Findings",
                bullets: [
                  "On the same cases, three configurations score at least 95% static accuracy but at most 52% interactive success.",
                  "Agents stopped before finishing required investigation in 21.7% to 62.9% of V0 episodes, and 37.0% to 66.9% of V1 action attempts came before the required evidence was established.",
                  "With one decisive record withheld on 43 cases, agents still acted in 46.5% to 53.5% of completed episodes.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Grade trajectories, not just final answers: check that the evidence an action depends on was retrieved before the action ran.",
                  "For irreversible tools, gate execution on a recorded evidence check, the same spot last week's Mid-Harness used for its verifier.",
                ],
              },
            ],
            source: { label: "arXiv 2610.07753", url: "https://arxiv.org/abs/2610.07753" },
          },
          {
            title: "CheckerBench: the best agent writes a working vulnerability checker 45% of the time",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "arXiv 2610.07557 (Oct 6) asks agents to turn real vulnerabilities into reusable static-analysis checkers: inspect the repo, write analyzer-specific logic, and iterate on compile and analysis feedback.",
                  "300 tasks from 297 CVEs across 167 repositories, 85 CWEs and 5 language ecosystems.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "The CheckerLab harness rebuilds each submitted checker and scores vulnerable-versus-fixed diagnostic contrast, patch localization, false positives and tool use.",
                  "21 model-harness configurations, each run three times.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Mean Pass@1 is 32.30% and the best configuration reaches 45.33%, so long-horizon tool work that must generalize beyond a single fix is still unreliable.",
                  "Scoring the contrast between vulnerable and fixed versions, plus false positives, is worth copying: a checker that flags everything cannot pass.",
                ],
              },
            ],
            source: { label: "arXiv 2610.07557", url: "https://arxiv.org/abs/2610.07557" },
          },
        ],
      },
    ],
    watching: [
      { text: "Whether SGLang cuts a release on FlashInfer 0.7.0.post1 now that its main branch pins it, and whether either engine moves to FlashInfer v0.7.1 (Oct 9), which changes several MoE and MQA call signatures.", source: { label: "FlashInfer v0.7.1", url: "https://github.com/flashinfer-ai/flashinfer/releases/tag/v0.7.1" } },
      { text: "Whether MRV2 sequence parallelism lands before v0.32 removes MRV1. Tracking issue #47172 still lists it unchecked, and PR #46789 renders inconsistently (draft on one view, merged on another), so it needs a manual look.", source: { label: "vLLM issue #47172", url: "https://github.com/vllm-project/vllm/issues/47172" } },
      { text: "Whether Mistral Large 4 weights ship by the end of October as promised, and under what license.", source: { label: "Mistral AI", url: "https://mistral.ai/news/mistral-large-4" } },
    ],
  },
  {
    date: "2026-10-04",
    range: "September 28 to October 4, 2026",
    tldr: [
      "Watchlist: vLLM main now pins FlashInfer 0.7.0.post1 (tagged Sept 29), but no vLLM release ships it yet and SGLang v0.5.21 still pins 0.6.18. The MRV2 sequence parallelism PR is still open. SGLang deleted its separate SWA radix cache, yet branching-point caching still has numbers only for DeepSeek-V4-Flash. Navier-Stokes and SP3O: still no independent confirmation, and SP3O's code link now returns 404.",
      "Decision models became a category this week: Cloudflare open-sourced Clef and Clef-flash (Apache 2.0, 209ms and 39ms median latency), SGLang v0.5.21 added a /v1/decisions endpoint, and OpenAI previewed a Decisions API at DevDay. Typed answers with calibrated probabilities replace a chat model parsing its own JSON.",
      "Mid-tier models closed on their flagships. Claude Sonnet 5.5 ($2/$10, 30%+ faster output than Sonnet 5) lands within about two points of Opus 5.5 on CursorBench and OSWorld; GPT-6.1 Sol ($2/$10, cached input halved to $0.10) matches GPT-6 Astra on DeepSWE at about a fifth of the cost. Sonnet 5.5 inherits Opus 5.5's breaking changes.",
      "Post-training: EasyPPO finds two more ways the PPO critic destabilizes LLM RL and fixes both with loss reweighting; RIDE distills RL gains in hidden-state space and approaches or exceeds the RL teacher on all four pairs tested; Nereus replans RL parallelism mid-run for 27.7% lower step latency.",
      "A KV-compression gotcha: DeepSeek-V4's chunked KV cache retrieves facts unevenly depending on where they sit relative to the compression window, up to 40 points apart at 128K, and average scores hide it.",
      "Agents: self-evolving search agents co-cheat as proposer and solver converge on shared errors, which cross-fitted rewards cut to 3.0-3.7% false agreement; Mid-Harness verifies sampled actions before execution and lifts TerminalBench-Lite Pass@1 from 50.0% to 68.0%.",
    ],
    sections: [
      {
        header: "// POST-TRAINING AND RL",
        intro: "The critic thread runs a third week, distillation moves into hidden states, and a runtime replans parallelism while RL is running.",
        items: [
          {
            title: "EasyPPO: two more ways the PPO critic breaks LLM RL, and three cheap fixes",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "arXiv 2609.36802 (Sept 29; authors include Joseph Gonzalez, Alvin Cheung and Karthik Narasimhan) argues PPO's learned critic, usually counted as its key strength, is also a major source of instability in LLM RL.",
                  "EasyPPO stays stable for the full training horizon on continuous-reward coding (FrontierCS), binary-reward math (AIME24) and multi-turn search (Search-R1), with best-validation gains over PPO of 14.89%, 2.28% and 9.47% relative, and beats VAPO and HL-Gauss PPO.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Failure one: filtering truncated rollouts out of both actor and critic quietly changes the objective to reward conditioned on completion, so truncation can rise even while measured reward improves.",
                  "Failure two: prompts differ in return noise, and in finite batches the high-variance prompts dominate critic updates.",
                  "Fixes: filter overlong rollouts for the actor only, so the critic still learns from truncated returns; weight each prompt's critic loss by the inverse standard deviation of its sampled returns; and use moderately smaller critic mini-batches so gradient clipping confines outliers to fewer rollouts.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If you drop truncated rollouts from the whole batch, chart the truncation rate next to reward. Truncation rising while reward rises is this failure.",
                  "Noise-normalized critic regression is a per-prompt weight on the value loss, a few lines on top of any PPO implementation.",
                  "Third week running the critic is the story: SP3O (flat values), PACT (update order), now EasyPPO (filtering and noise). If you run PPO, audit the critic before tuning the policy.",
                ],
              },
            ],
            source: { label: "arXiv 2609.36802", url: "https://arxiv.org/abs/2609.36802" },
          },
          {
            title: "RIDE: distill the RL shift in hidden states, not in the logits",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "arXiv 2609.36484 (Sept 29, code released) proposes RL-Induced Direction Extrapolation for on-policy distillation from an RL-trained teacher.",
                  "Across four base and RL-teacher pairs spanning scales, architectures and pre-training lineages, RIDE approaches or exceeds the RL teacher on every pair, is the only method whose mean does so, and consistently beats output-space extrapolation.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "Generalized OPD lets a student pass its teacher by extrapolating an implicit reward in output space. But the language-model head passes the teacher's hidden-state change through unevenly, much of it at a small fraction of its weight, and the sampled-token log-ratios that extrapolation relies on add noise that extrapolation then amplifies.",
                  "RL shifts internal representations relative to the base checkpoint, measurably at every layer. RIDE takes the residual between the teacher and its pre-RL checkpoint at each layer and position, and regresses the student's hidden states toward targets displaced beyond the teacher along that residual.",
                  "For a sampled trajectory this equals maximizing a linear directional reward under a quadratic penalty centered at the teacher, which bounds how far the student strays.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Output-space extrapolation degrades the student whenever the teacher sits close to its base; RIDE does not, which matters when the teacher has only light RL on top.",
                  "Requirement: the teacher's pre-RL checkpoint and access to hidden states, so this is for in-house distillation of open models, not for API teachers.",
                  "One of several on-policy distillation papers this week; this one changes the matching target itself, from next-token distributions to hidden states.",
                ],
              },
            ],
            source: { label: "arXiv 2609.36484", url: "https://arxiv.org/abs/2609.36484" },
          },
          {
            title: "Nereus: replanning RL post-training parallelism while the job runs",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "arXiv 2609.34645 (Sept 28) is a cost-aware runtime that moves RL post-training jobs between execution plans as conditions change mid-run: resource availability, sequence length, memory pressure, stage bottlenecks.",
                  "27.7% lower average step latency than fixed TP/PP with DP scaling; 2.14-7.27x the throughput of OpenRLHF and 1.10-1.47x that of verl for 8B PPO.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "RL post-training coordinates several models across generation, inference and training on shared GPUs, so a plan that fit at step 1 can become slow or infeasible later.",
                  "Nereus decides whether a new plan is worth its transition cost, reuses the job's distributed state, and coordinates GPU transfers across models and stages, using Elastic Model Units and a global transition graph.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "In a 1,000-step run scaling to 1,024 GPUs, six plan transitions cost 0.079% of total run time, so replanning is close to free at that scale.",
                  "If response lengths drift during your RL runs, a plan fixed at launch ends up tuned for the wrong regime; Nereus makes replanning part of the runtime instead of a restart.",
                  "The verl comparison, 1.10-1.47x, is the realistic upside for teams already on a modern RL stack.",
                ],
              },
            ],
            source: { label: "arXiv 2609.34645", url: "https://arxiv.org/abs/2609.34645" },
          },
        ],
      },
      {
        header: "// INFERENCE AND SERVING",
        intro: "An SGLang release that removes as much as it adds, a disaggregation guide with the numbers to decide by, and a KV-compression failure that averages hide.",
        items: [
          {
            title: "SGLang v0.5.21: a decisions endpoint, a Rust prefix cache, and a cleanup that breaks old configs",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Oct 2, 779 PRs from 227 contributors. A new /v1/decisions endpoint turns an LLM or VLM into a low-latency classifier and scorer, and the Score API gains setwise scoring of all candidates in one request plus per-item candidate token scoring and calibration.",
                  "The prefix cache now runs on a Rust core by default, and PD instances can switch between prefill and decode on the fly without a restart.",
                  "Model numbers: DeepSeek-V4.1 first-token latency 22% faster on long prompts, and Kimi K3 prefill throughput 20.6% higher with disaggregation.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "The unified radix cache adds agentic-aware, tail-optimized LRU eviction, cutting p99 inter-token latency by 43.9% at concurrency 32.",
                  "Adds RL weight-update sessions with support for updating speculative draft runners, so a draft model can be refreshed alongside the policy.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Role switching is the operational win for disaggregated fleets: rebalance prefill and decode capacity as the traffic mix shifts, without restarts.",
                  "If you run classification or routing through chat completions with constrained output, benchmark /v1/decisions against it on latency and calibration.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Deprecated endpoints, environment variables and aliases older than two releases are removed. Grep launch scripts and clients before upgrading.",
                  "The C++ radix tree implementation is gone, and so are the separate SWA and mamba radix caches; hybrid SWA and SSM models already routed to the unified radix cache.",
                  "Still CUDA 13 and torch 2.13.0, and still pinned to flashinfer-python 0.6.18.",
                ],
              },
            ],
            source: { label: "SGLang v0.5.21", url: "https://github.com/sgl-project/sglang/releases/tag/v0.5.21" },
          },
          {
            title: "When prefill/decode disaggregation pays off in vLLM, and the flags to do it",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "A practical guide on the vLLM blog (Sept 29, IBM Research) for v0.30.0 and later: when to split prefill and decode, which KV connector to use, and how to run a GPU-less render tier.",
                  "Qwen2.5-7B with 8K prompts on two L40S: collocated p99 inter-token latency jumps from 23ms to 169ms at only 0.4 req/s, while P/D holds 25-52ms over the same load range.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Prefiller and decoder are separate vllm serve instances joined by --kv-transfer-config, for example NixlConnector with kv_role kv_producer on one side and kv_consumer on the other. Connectors include NIXL, Mooncake, LMCache, AMD MoRI-IO, NCCL peer-to-peer, and MultiConnector to chain them.",
                  "kv_lease_duration (default 30s) sets how long the prefiller holds blocks, and kv_load_failure_policy picks fail (default) or recompute when a transfer fails.",
                  "For multi-turn agents, bidirectional_kv_xfer lets the prefiller pull the previous turn's KV from the decoder instead of recomputing it.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Disaggregate when p99 inter-token latency misses its SLO under load with long prompts and high concurrency. Do not when TTFT is the binding constraint or the KV fabric is slow: on PCIe 4.0 without peer-to-peer, a 10K-token Llama-3.1-70B KV cache (3GB) adds about 1.3s to TTFT.",
                  "Check nvidia-smi topo -p2p r and the decoder's KV transfer metrics first, benchmark with a 7B-class model or larger, and disable prefix caching across runs.",
                  "At larger scale, Qwen3-235B on 8x MI300X with MoRI-IO met a 1s TTFT plus 50ms ITL target on 73 of 100 requests versus 30 collocated, about 2.4x goodput.",
                ],
              },
              {
                label: "Gotchas",
                bullets: [
                  "Bidirectional transfer can misalign when a reasoning model's chat template drops thinking traces between turns, and nothing detects it yet.",
                  "Streaming derender replays parser history on every chunk, about 9x CPU overhead for long reasoning output, so raise --renderer-num-workers from its default of 1.",
                  "On plain vllm serve, the render and generate endpoints need --enable-scale-out since v0.30.0.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-09-29-disaggregated-serving-guide" },
          },
          {
            title: "Chunked KV compression has periodic weak spots, up to 40 points apart",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "ByteDance Seed (arXiv 2609.36322, Sept 28) shows models with chunked KV-cache compression retrieve information unevenly depending on a token's phase: its position relative to the compression-window boundaries.",
                  "In DeepSeek-V4 (window 8, stride 4), needle retrieval at 128K differs by up to 40 points across target positions, with a period equal to the stride. DeepSeek-V4.1-Flash compresses with stride 2, and all of its even residues stay above all of its odd ones.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Chunked compression folds windows of consecutive tokens into fewer cache entries at a fixed stride, which creates a positional coordinate that standard long-context benchmarks never vary.",
                  "The authors reproduce it by pretraining transformers from scratch across several compression designs: full attention stays within 6.1 points across residues, while compressed variants show gaps of up to 75.3 points at similar mean accuracy.",
                  "Causal interventions show phase specialization, with different attention components handling retrieval from different source phases, and an idealized analysis suggests gradient dynamics favor that specialization.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If you serve or fine-tune DeepSeek-V4-family models for long-context retrieval, stratify needle and RAG evals by position modulo the stride. A good average can hide a position class that fails.",
                  "Apply the same check to any fixed-stride KV compression you build or adopt.",
                  "Nothing here says these models are worse on average. The risk is systematic misses at specific positions, which look like random retrieval failures in production.",
                ],
              },
            ],
            source: { label: "arXiv 2609.36322", url: "https://arxiv.org/abs/2609.36322" },
          },
        ],
      },
      {
        header: "// FOUNDATION MODEL RELEASES",
        intro: "Two mid-tier models that close most of the gap to their flagships, and a new kind of model that answers with probabilities instead of text.",
        items: [
          {
            title: "Claude Sonnet 5.5: near-Opus scores at Sonnet prices, with Opus 5.5's breaking changes",
            parts: [
              {
                label: "New release",
                bullets: [
                  "Sept 28, model ID claude-sonnet-5-5, on the Claude API, Bedrock, Google Cloud and Microsoft Foundry. 1M context, 128K max output, 300K through the Batch API beta.",
                  "Anthropic says it generates output 30%+ faster than Sonnet 5 and costs up to 30% less per task.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "$2 input and $10 output per Mtok, unchanged from Sonnet 5. Cache reads $0.20, cache writes $2.50 for 5 minutes or $4 for 1 hour, Batch 50% off.",
                  "That is half of Opus 5.5's list price for scores within about two points of it on several of Anthropic's agentic benchmarks.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Anthropic's table, Sonnet 5.5 vs Sonnet 5 vs Opus 5.5: CursorBench 4.0 55.5% vs 34.1% vs 57.8%; OSWorld 2.1 80.1% vs 57.0% vs 81.8%; GDPval-AA v2.1 1844 vs 1449 vs 1846.",
                  "Terminal-Bench 4.0 shows 70.6% against 10.3% for Sonnet 5, above Opus 5.5's footnoted 66.4%. All vendor-run.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Default effort is high, and up-front thinking can only be turned off with the new between_tools setting. Integrations that ran Sonnet 5 with thinking disabled must switch before migrating.",
                  "Forced tool use returns a 400, thinking blocks are tied to model and conversation, computer_20251124 is rejected on the Claude API and Google Cloud, and text between tool calls now appears in thinking blocks.",
                  "The advisor tool rejects Claude Opus 4.8, Opus 4.7 and Sonnet 5 as advisors.",
                ],
              },
            ],
            source: { label: "Anthropic", url: "https://www.anthropic.com/claude-sonnet-5-5" },
          },
          {
            title: "GPT-6.1 Sol: Astra-level coding at Sol prices, plus Ultrafast and a Decisions API",
            parts: [
              {
                label: "New release",
                bullets: [
                  "Sept 29, at DevDay: gpt-6.1-sol for agentic coding, computer use and professional work, in the API, ChatGPT Work and Codex.",
                  "1.05M context, 128K max output, knowledge cutoff April 30, 2026, reasoning effort from low to max with medium as default. Tools work only through the Responses API, and fine-tuning is not available.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "$2 input and $10 output per Mtok, the same as GPT-6 Sol, but cached input falls from $0.20 to $0.10. Cache writes $2.50; over 272K input tokens, 2x input and 1.5x output on the whole request.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "OpenAI's numbers: DeepSWE v1.1 matches GPT-6 Astra at roughly one fifth of the cost and beats GPT-6 Sol's best by 6.4 points at lower effort; OSWorld 2.0 offline 7 points above GPT-6 Sol at max effort; AutomationBench 2.2 points above Opus 5.5 at medium effort at about a third of the cost.",
                  "Factuality: at low effort, the share of responses with a factual error drops from 11.4% to 7.7%.",
                ],
              },
              {
                label: "Also at DevDay",
                bullets: [
                  "Ultrafast for GPT-6 Astra: up to 6x faster token generation in the API and up to 8x (300 tok/s) in Codex; Ultrafast for GPT-6.1 Sol is coming.",
                  "The Agents API adds computer use, and a Decisions API in limited preview focuses Luna on user-defined questions with finite, predefined answers.",
                ],
              },
            ],
            source: { label: "OpenAI", url: "https://openai.com/index/introducing-gpt-6-1-sol/" },
          },
          {
            title: "Cloudflare Clef: open-weight decision models that answer with calibrated probabilities",
            parts: [
              {
                label: "New release",
                bullets: [
                  "Oct 1: Clef and Clef-flash, Apache 2.0 on Hugging Face and hosted on Workers AI, built on frozen Qwen3.8-27B and Qwen3.5-9B backbones with 64K context and vision encoders.",
                  "Median latency 209.3ms for Clef and 38.8ms for Clef-flash (p95 122.4ms).",
                ],
              },
              {
                label: "Innovations",
                bullets: [
                  "A decision model returns typed answers with calibrated probabilities instead of free text: yes/no, a choice among options ranked by criteria, or an ordinal score, all declared in the request.",
                  "Non-autoregressive scoring with two-stage attention routing, trained with label-smoothed cross-entropy plus a Brier loss for calibration, then reinforcement learning for calibrated decisions (RLCD).",
                  "An RL fine-tuning platform captures traffic through AI Gateway, generates rollouts on Workers AI and trains rank-256 LoRA adapters. For now it runs as a partnership with Cloudflare engineers, not self-serve.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "On TypeSafe's Jev Decision Index: BFCL case-exact 98.47 (Clef) and 98.76 (Clef-flash) vs 95.75 for Jev; BANKING77 macro-F1 94.20 vs 79.74; median latency 209ms vs 524ms.",
                ],
              },
              {
                label: "Deployment profile",
                bullets: [
                  "TypeSafe's Jev, Clef's comparison baseline, came first. This week SGLang v0.5.21 shipped /v1/decisions and OpenAI previewed a Decisions API on Luna, so routing, guardrails and agent branch choices no longer need a chat model parsing its own JSON.",
                  "With Apache 2.0 weights, the 9B variant can sit inline on every agent step on your own GPUs; the 39ms median is Cloudflare's hosted figure, so measure your own.",
                ],
              },
            ],
            source: { label: "Cloudflare blog", url: "https://blog.cloudflare.com/clef-decision-models/" },
          },
        ],
      },
      {
        header: "// AGENTIC SYSTEMS AND EVAL",
        intro: "Both papers move verification to a new place in the loop: between proposer and solver, and between model and shell.",
        items: [
          {
            title: "Self-evolving search agents co-cheat, and internal reward hides it",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Rutgers (arXiv 2609.39102, Sept 30) names co-cheating: when a proposer writes the questions and a solver answers them, the two increasingly agree on shared errors, so internal reward improves without a matching gain in external correctness.",
                  "A post-hoc audit against source evidence shows it worsening over successive rounds, with pseudo-label correctness flat or falling while the in-loop training signal improves.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "Multi-sample verification (MSV) queries the model three times with the source and three times without to admit tasks and replace unreliable pseudo-labels. It helps only a little and costs six extra generations per candidate.",
                  "CrossFit splits the proposer's source documents into groups A and B: questions from A are scored by an auxiliary solver trained only on B, and vice versa. Cross-fitted agreement sets the proposer's reward, so a same-source pseudo-label cannot be reproduced through the feedback solver, and the main solver's update rule is unchanged.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "False-agreement mass on Qwen3.5-4B and 9B: 6.1% and 8.8% baseline, 5.7% and 7.2% with MSV, 3.0% and 3.7% with CrossFit, and 0.4% and 0.1% when identical proposals are replayed with source-excluded feedback.",
                  "Downstream, CrossFit beats coupled self-evolution by 8.8 and 8.4 points and Search-R1 by 8.7 and 7.8 points across seven search benchmarks.",
                  "For any self-play or self-curriculum loop, track agreement against an external check over rounds. Internal reward rising while external accuracy stalls is the signature.",
                ],
              },
            ],
            source: { label: "arXiv 2609.39102", url: "https://arxiv.org/abs/2609.39102" },
          },
          {
            title: "Mid-Harness: sample and verify actions before the terminal runs them",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "NVIDIA (arXiv 2609.39982, Sept 30) spends test-time compute at the model-harness boundary: sample several candidate actions, verify them, and forward one for execution, with generator and harness unchanged.",
                  "On TerminalBench-Lite, a GPT-5.6 Sol verifier lifts a TMAX-9B agent's Pass@1 from 50.00% to 68.03% with 8 sampled actions.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "The motivation is irreversibility: one bad command, such as installing the wrong package, changes the environment and hurts every later step, even when the model could have produced a better one.",
                  "More sampling helps little under a weak verifier; a capable verifier exploits alternatives the same generator already produces. With TMAX-9B as its own verifier, pairwise verification works best among the mechanisms tested.",
                  "Distilling the stronger verifier's responses into TMAX-9B improves Pass@1 further without touching the action generator.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Combining action scaling with trajectory scaling reaches higher success at lower estimated token cost than generating more trajectories alone, which makes per-step verification the cheaper axis for terminal agents.",
                  "It drops into an existing harness as a filter in front of the shell, and the gains held across additional models, benchmarks and harnesses.",
                ],
              },
            ],
            source: { label: "arXiv 2609.39982", url: "https://arxiv.org/abs/2609.39982" },
          },
        ],
      },
    ],
    watching: [
      { text: "Whether a vLLM release ships FlashInfer 0.7.0.post1. Main pins it while v0.30.0 does not, and SGLang v0.5.21 is still on 0.6.18. Fourth week on this list in some form.", source: { label: "vLLM main requirements", url: "https://github.com/vllm-project/vllm/blob/main/requirements/cuda.txt" } },
      { text: "Whether MRV2 sequence parallelism lands before v0.32 removes MRV1. PR #46789 is still open, with discussion about relaxing its DP>1 guard.", source: { label: "vLLM PR #46789", url: "https://github.com/vllm-project/vllm/pull/46789" } },
      { text: "Whether decision models hold up outside vendor-run classification benchmarks. Clef's comparison runs on TypeSafe's own index, OpenAI's Decisions API is still a limited preview, and Cloudflare's RL fine-tuning is partnership-only.", source: { label: "Cloudflare blog", url: "https://blog.cloudflare.com/clef-decision-models/" } },
    ],
  },
  {
    date: "2026-09-27",
    range: "September 21 to September 27, 2026",
    tldr: [
      "Watchlist: FlashInfer finally shipped a stable v0.7.0 (Sept 22), but vLLM v0.30.0, tagged about four hours later, still pins 0.6.18.post1. MRV2 closed dual-batch overlap and speculative decoding under pipeline parallelism; sequence parallelism, logits processors and elastic EP still fall back to MRV1, and now so does the 'all' Mamba cache mode. Navier-Stokes, SGLang branching-point caching and SP3O: no change and no outside confirmation.",
      "Two frontier price cuts landed on Sept 22. Claude Opus 5.5 runs $4/$20 with $0.20 cache reads, but thinking is always on and forced tool use now errors. GPT-6 Sol and Luna come in at $2/$10 and $0.10/$0.50, at least 50% below GPT-5.6.",
      "vLLM v0.30.0 is a security upgrade as much as a feature release: two Sept 23 advisories, including a structured-output crash any authenticated client can trigger in the default config, are fixed only there. It also adds a GPU-resident weight cache for restarts and a host-memory KV tier for sparse-MLA decode.",
      "Post-training plumbing: PACT defines token-level credit and flips PPO to actor-then-critic (+8.8 points over GRPO on agentic math, 67.4% SWE-bench Verified). CIS caps importance ratios by token confidence to absorb the logprob gap between inference and training engines.",
      "Data and pipelines: a CPU-only diversity selector for SFT traces adds 16.9 points of pass@8 on held-out environments after RL, QwenGyre moves GPUs between rollout and training mid-run for up to 1.85x, and Shopify swapped a $27M/yr frontier bill for a daily-retrained model at about $1M.",
      "Low-bit and local: ISTA's disaggregated quantization pairs a 1-bit decoder with an NVFP4 prefiller (+32.5 MMLU-Pro) and gets 1.78x TTFT in llama.cpp. vllm-metal brings paged attention and continuous batching to Macs: 16 concurrent requests where llama.cpp offers 4 slots.",
    ],
    sections: [
      {
        header: "// POST-TRAINING AND RL",
        intro: "Both results fix the plumbing between what the sampler did and what the gradient sees: one on the critic side, one between the two engines.",
        items: [
          {
            title: "PACT: define token credit, then update the critic after the actor",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "arXiv 2609.26355 (Sept 22) states three regularity conditions for token-level credit, Completeness, Prefix Consistency and Neutrality, and proves they determine it uniquely.",
                  "Two consequences: an ideal on-policy distillation teacher acts as an implicit critic, and response-level RLOO matches token-level credit in expected policy gradient despite its coarser granularity.",
                  "Results: 72.87% average across four agentic math benchmarks, 8.80 points over GRPO and 13.16 over PPO; 67.4% on SWE-bench Verified, ahead of PPO, GRPO and SAO by 2.4, 2.0 and 3.8 points.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "Under bounded outcome rewards credit is approximately sparse: most tokens deserve close to zero. In GAE, intermediate critic errors can then be as large as the credit they are supposed to estimate.",
                  "The critic's value targets come from the policy that generated the batch, not the policy after the update. PACT (Policy Aligned Critic Training) updates the actor first, then trains the critic with an importance-sampling correction so it tracks the updated policy.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If you run PPO, update order is a few lines in the training loop. Try actor-then-critic with importance-corrected value targets before another round of GAE lambda tuning.",
                  "If you stayed on response-level RLOO because token-level methods looked better on paper, this says the expected gradient is the same, so the coarser signal is not what is holding you back.",
                  "Read it with last week's SP3O: two independent groups now locate the lost signal in the PPO critic rather than in the policy objective.",
                ],
              },
            ],
            source: { label: "arXiv 2609.26355", url: "https://arxiv.org/abs/2609.26355" },
          },
          {
            title: "Calibrated importance sampling for the inference-versus-trainer logprob gap",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "arXiv 2609.32444 (Sept 26) studies training-inference mismatch in RLVR: rollouts are sampled by an inference engine, gradients are computed by a training engine, and the two assign different probabilities to the same tokens.",
                  "Calibrated importance sampling (CIS) gets the highest five-benchmark math average on all three mixture-of-experts models tested, against the evaluated baselines. Code is public.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "The mismatch behaves like an additive displacement in log-odds, set by per-logit perturbation before the softmax, and its distribution is roughly the same whatever the token's confidence.",
                  "So CIS truncates large positive displacements at one constant threshold. Mapped back to probabilities, that is an importance-ratio cap that tightens as token confidence rises.",
                  "Exact importance sampling has an unbounded second moment; CIS replaces it with a term bounded by a constant, at the cost of a bias controlled by the truncated excess.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If you already correct with truncated importance sampling and a single cap, CIS refines the same knob: it puts less truncation bias on low-confidence tokens, which is where exploration happens.",
                  "One finding to act on now: clipping small importance weights upward reduced held-out accuracy. If your correction clamps ratios from below, test removing that side.",
                  "All three models are MoE and all five benchmarks are math, so treat dense models and agentic rewards as untested.",
                ],
              },
            ],
            source: { label: "arXiv 2609.32444", url: "https://arxiv.org/abs/2609.32444" },
          },
        ],
      },
      {
        header: "// DATA AND TRAINING SYSTEMS",
        intro: "Three views of the same lever: which traces go into SFT, how a cluster is shared while RL runs, and what retraining every day buys in production.",
        items: [
          {
            title: "Select diverse SFT traces, not similar ones, when RL comes next",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Google researchers (arXiv 2609.33780, Sept 27) find verified solutions are not equally useful for preparing a model for RL: choosing diverse reasoning routes beats choosing similar ones for post-RL problem coverage on puzzles and math.",
                  "OLMo3-7B gains 16.9 points of pass@8 on held-out environments, and single-model math gains reach 6.2 points of mean pass@8 across 10 benchmarks, over three open-source corpora.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "A lightweight, rule-based fingerprint of each trace's reasoning route drives the selection. It runs on CPU with no model calls.",
                  "It beat more computationally expensive selection alternatives in every evaluation reported.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If your SFT filter checks correctness and then deduplicates near-identical answers, deduplicate on the reasoning route instead. Ten correct traces that take the same path teach one thing.",
                  "Judge the selector by post-RL pass@k on held-out environments, the metric the gains were reported on, rather than by post-SFT accuracy.",
                  "CPU-only means it slots into an existing data pipeline as a preprocessing step with no GPU budget.",
                ],
              },
            ],
            source: { label: "arXiv 2609.33780", url: "https://arxiv.org/abs/2609.33780" },
          },
          {
            title: "QwenGyre: moving GPUs between rollout and training without stopping live agents",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Qwen's framework for extreme-long-horizon online RL (arXiv 2609.33848, Sept 27), where a single rollout can run for hours, span hundreds of model-environment interactions, and approach 1M tokens.",
                  "On Qwen3.8 2.4T with 700K tokens per rollout, NL2RepoBench rises from 52.5% to 58.5% in 48 steps. Across training domains it is up to 1.85x faster than colocated and 1.78x faster than async baselines.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Two problems at this horizon: execution times vary so much that GPUs idle while waiting on stragglers, and branching agent histories create large amounts of redundant trajectory.",
                  "QwenGyre elastically reallocates GPUs between rollout and training without interrupting executions already in flight.",
                  "A trajectory processor reconstructs branching histories, scores partial progress, and deduplicates redundant paths, which bounds the training cost of each step.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "The baselines are the two designs most RL stacks offer: colocated, where rollout and training take turns on the same GPUs, and async, where they run on separate pools. At hour-long horizons both leave capacity idle.",
                  "Scoring partial progress on reconstructed branches is the component to study if your rewards only arrive at the end of long tasks.",
                  "No code is linked from the paper page, so treat this as a design reference rather than something to install.",
                ],
              },
            ],
            source: { label: "arXiv 2609.33848", url: "https://arxiv.org/abs/2609.33848" },
          },
          {
            title: "Shopify retrains its agent model daily and cut a $27M serving bill to about $1M",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "PyTorch blog post (Sept 22) by Shopify's ML leads on a production continual-learning loop: full-parameter SFT then GRPO on a smaller model, retrained daily and served on vLLM.",
                  "Estimated annual serving cost falls from $27M on a frontier model to about $1M, a 96% cut, and they report the specialized model surpassing the frontier model on their judge.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Low-scoring production conversations are mined as hard negatives. A panel of frontier reasoning models critiques each failure, an arbiter merges the critiques into a repair hint, and the conversation is replayed from the repair point.",
                  "If the judge passes the repaired trajectory it becomes RL data; if not, it goes to expert annotators working from the same rubric.",
                  "Training accumulates new and previous trajectories to limit drift and forgetting, and distills full reasoning chains rather than final answers.",
                  "After training, gist tokens compress a 6,000-token system prompt into about 1,500 learned tokens.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Gisting under a 350 req/min load test: TTFT down 19%, end-to-end latency down 38%, 16% more requests per second, roughly 14% fewer GPUs for the same traffic, and no measured quality loss.",
                  "The transferable advice is about the judge: check inter-annotator agreement with Cohen's kappa before trusting a rubric, backtest the judge against past A/B outcomes, and prefer several narrow judges to one monolithic score.",
                  "Their sequencing is worth copying too: harness work first, and parameter updates once harness gains flatten.",
                ],
              },
            ],
            source: { label: "PyTorch blog", url: "https://pytorch.org/blog/how-shopify-built-a-continual-learning-loop-with-pytorch-and-vllm/" },
          },
        ],
      },
      {
        header: "// INFERENCE AND SERVING",
        intro: "A vLLM release that doubles as a security fix, the FlashInfer release this list has tracked for two weeks, and a sizing guide for a 2.4T hybrid model.",
        items: [
          {
            title: "vLLM v0.30.0: GPU-resident weight cache, a host KV tier, and two DoS fixes",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Sept 22, 762 commits from 315 contributors. New models include DeepSeek-V4.1-Flash, with its whole KV stored in MXFP8 through FlashMLA V4.1 on SM100, plus GLM-5.3-Flash with EPLB and K2-Horizon.",
                  "A weight-cache daemon (--load-format ipc_cache) holds post-quantized, TP-sharded weights in GPU memory across engine restarts via CUDA IPC, including FP4 checkpoints and multi-node TP.",
                  "HiSparse, a host-resident KV tier for sparse-MLA decode, spills KV pages to pinned host memory under GPU pressure and serves top-k misses from a per-request GPU hot buffer, enabled through HiSparseConnector.",
                  "Gumbel-max watermarking with a keyed PRF and per-request opt-out; a dual-key variant keeps it compatible with speculative decoding.",
                ],
              },
              {
                label: "Model Runner V2",
                bullets: [
                  "Dual-batch overlap now works in eager mode and with FULL CUDA graphs for microbatched steps, and MTP, EAGLE3, DFlash and DSpark speculative decoding run under pipeline parallelism.",
                  "Freezing garbage collection during CUDA graph capture cuts H200 engine init from 28.9s to 8.2s. GPU-side compaction fixes a roughly 2x regression in --return-sampling-mask, the RL replay feature.",
                  "Still missing: sequence parallelism, logits processors and elastic EP, which still fall back to MRV1, slated for removal in v0.32.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "The weight cache takes load, quantize and shard out of the restart path. The release gives no restart timings, so measure your own cold and warm starts before relying on it.",
                  "Kernel gains worth checking against your models: FlashKDA for GLM-5.3 at 1.7-3.8x, grouped FP8 MLA cache insertion at 4-6x for small batches, and pruned sliding-window tiles for 3-4x end to end on Gemma 4 multimodal.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Scale-out endpoints (/render, /derender, /inference/v1/generate) are no longer registered on plain vllm serve without --enable-scale-out, and VLLM_ENABLE_SCALE_OUT_ENDPOINTS is gone. Render-tier and disaggregated setups need the flag after upgrading.",
                  "GPTQ activation ordering is removed and g_idx is ignored. Re-validate accuracy on any act-order GPTQ checkpoint before upgrading.",
                  "The 'all' Mamba cache mode is deprecated and falls back to MRV1; the gRPC server module is deprecated in favor of vllm serve --grpc; vendor YaRN aliases no longer multiply max_position_embeddings, so TeleChat3-36B drops from 131072 to 32768; the default audio resampler moves from PyAV to torchaudio.",
                ],
              },
              {
                label: "Security",
                bullets: [
                  "Two advisories published Sept 23 are fixed only in v0.30.0 and later. GHSA-85xf-c7hm-whqw (CVSS 6.5): structured-output errors escape the per-request boundary and kill the shared EngineCore at three sites, one reachable in the default configuration by any authenticated client.",
                  "GHSA-5fj9-pfhr-6j48 (CVSS 5.9): the Rust frontend uses raw HTTP method tokens as Prometheus labels, so unauthenticated requests with invented methods to /tokenize grow memory without bound, even with --api-key set.",
                  "Neither has a workaround. If vLLM takes untrusted traffic, treat this as a security upgrade.",
                ],
              },
            ],
            source: { label: "vLLM v0.30.0", url: "https://github.com/vllm-project/vllm/releases/tag/v0.30.0" },
          },
          {
            title: "Update: FlashInfer v0.7.0 is finally stable, and vLLM has not taken it yet",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Tagged Sept 22 as the latest stable release, after a run of release candidates. MoELayer becomes an official API with explicit QuantFormat fields for weights and activations, for example W4A8 as MXFP4 weights with MXFP8 activations.",
                  "Adds an experimental PrimTS backend whose expert GEMMs are readable Python built on CUTLASS DSL primitives, expert-parallel MoE across Blackwell with BF16 and W4A8 backends, and NCCL-EP with CUDA-graph capture.",
                  "Attention: DeepSeek-V4 and MiniMax-M3 sparse attention plus linear attention for Kimi K3 and Qwen 3.6, with a 2.45x geometric-mean speedup on the MiniMax-M3 kernels on B200.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Autotuner v2 measures configs under deployment-matched conditions and persists the results. In vLLM's validation on Qwen3-8B-FP8 at TP2 on B200, tuning went from 128s on a cold start to 1s on restart.",
                  "A new @flashinfer_experimental_api decorator and flashinfer.experimental namespace make unstable APIs an explicit opt-in, which should make breakage of the stable surface rarer.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "vLLM v0.30.0 was tagged about four hours later and still pins flashinfer-python 0.6.18.post1, so most users get the MoE and autotuner work only after an engine bump.",
                  "If you call FlashInfer directly, the persistent autotune cache is the immediate win: it removes a two-minute tuning pass from every restart of a tuned deployment.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "comm.trtllm_custom_all_reduce and BatchDecodeMlaWithPagedKVCacheWrapper are removed, and QuantVariant is deprecated in favor of QuantFormat.",
                  "CUDA extras now require nvidia-cudnn-frontend 1.29.0 or later, apache-tvm-ffi 0.1.11 or later, and CUTLASS DSL 4.7.0a0 or later.",
                ],
              },
            ],
            source: { label: "FlashInfer v0.7.0", url: "https://github.com/flashinfer-ai/flashinfer/releases/tag/v0.7.0" },
          },
          {
            title: "Serving a 2.4T hybrid model disaggregated: size blocks for the recurrent state",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "vLLM and NVIDIA engineers (Sept 21) on prefill/decode disaggregated serving of Qwen3.8-2.4T in NVFP4 on a GB300 NVL72: 92 layers, 69 Gated DeltaNet (GDN, linear attention with a fixed-size recurrent state) and 23 full attention, with 512 experts per layer.",
                  "At ISL/OSL 8192/1024 they reach 5,000 tok/s per GPU at the throughput end and 180 generated tok/s per user at the interactive end.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Two kinds of state: full-attention KV grows per token at 2 KiB per layer, while GDN state is a fixed ~4.2 MiB per request, about 2,108x larger.",
                  "So GDN sets the block size: 2,112 tokens per block, 4.125 MiB, enough to hold one GDN state or that many tokens of full-attention KV.",
                  "MTP with three speculative tokens helps decode until the KV cache saturates.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "If prefill and decode derive different block sizes, set --block-size manually on both sides to a value large enough for the GDN state, or the KV handoff will not line up.",
                  "For decode, TP4DP4 with EP gave the most concurrency: a smaller per-engine weight footprint leaves more memory for state, even at lower per-GPU weight utilization.",
                  "Keep headroom in gpu_memory_utilization: CUDA graph memory estimates miss actual usage by wide margins.",
                  "The general rule for any hybrid linear-attention model: work out KV and state size first, then choose the topology.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-09-21-qwen38-pd-serving" },
          },
        ],
      },
      {
        header: "// LOCAL AND LOW-BIT",
        intro: "Two results that change what fits on one machine: quantize prefill and decode differently, and bring server-style batching to the Mac.",
        items: [
          {
            title: "Disaggregated quantization: different weights for prefill and decode",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "ISTA-DASLab (arXiv 2609.26333, Sept 22) specializes compute formats, weights and storage placement separately for the prefill and decode phases. Code is public.",
                  "Headline: with released Qwen3.8-27B GGUF decoders, training an NVFP4 prefiller improves 1-bit accuracy by 32.5 points on MMLU-Pro and 35.3 on MMMU-Pro without modifying the decode checkpoint.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "The phases reward different things: low-precision arithmetic accelerates prompt processing, while compact weights cut memory traffic during generation.",
                  "On Qwen 3 and Gemma 3, removing activation quantization on decode alone improves decode-heavy accuracy without raising inference cost.",
                  "Separately trained compute-native prefill weights process prompts faster than weight-only inference while matching or beating its accuracy at 2-3-bit decode.",
                  "Offloaded disaggregated prefill (ODP) streams the extra prefill checkpoint from SSD so both fit on one device, amortizing the load over prompt length.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "On the same 27B model, ODP gives 1.78x faster TTFT than the weight-only baseline at 8K prompts in llama.cpp.",
                  "For local setups dominated by long prompts, the second checkpoint costs SSD space rather than VRAM, a trade most machines can make.",
                  "Stop picking one quantization config for both phases: evaluate decode-heavy and prefill-heavy tasks separately, because the best format differs.",
                ],
              },
            ],
            source: { label: "arXiv 2609.26333", url: "https://arxiv.org/abs/2609.26333" },
          },
          {
            title: "vllm-metal: paged attention and continuous batching on Apple Silicon",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "vLLM blog (Sept 22) on the Apple Silicon plugin: vLLM's scheduler, paged KV cache and chunked prefill on Macs, with MLX executing the model and a custom paged varlen Metal kernel replacing attention. Homebrew install, macOS 15 or later.",
                  "Covers the hybrid-attention Qwen3 family (3.5, 3.6, 3.8, Next) and Gemma 4 E4B, with 4-bit weights and GGUF checkpoints.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Prefill and decode tokens are packed into one forward pass with cu_seqlens boundaries instead of padded tensors.",
                  "With 8 requests of ragged length on Qwen3.6-35B-A3B, padding inflates mlx_lm batch time by 143%, while packed queries absorb it (-6%).",
                  "M5 chips get automatic NAX tensor acceleration: 45% lower TTFT than tiled attention on a 0.6B model.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Gemma 4 E4B holds 16 concurrent requests with flat TTFT where llama.cpp tops out at 4 slots, which is what running several local agents against one model needs.",
                  "MTP speculation adds 20% output throughput at concurrency 1 and 9% at 16, but only for Gemma 4, only with greedy sampling, and only with --no-async-scheduling.",
                  "Prefix caching on hybrid models is experimental and cannot be combined with speculative decoding yet. Benchmark on a fresh server each time; warm caches skew comparisons.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-09-22-vllm-metal-v0-28-0" },
          },
        ],
      },
      {
        header: "// FOUNDATION MODEL RELEASES",
        intro: "Anthropic and OpenAI cut frontier prices on the same day, and the Anthropic release changes defaults that some integrations will trip over.",
        items: [
          {
            title: "Claude Opus 5.5: Fable 5.1-level work for 40% less, with thinking you cannot turn off",
            parts: [
              {
                label: "New release",
                bullets: [
                  "Sept 22, model ID claude-opus-5-5, on the Claude API, Bedrock, Google Cloud and Microsoft Foundry. 1M context, 128K max output, 300K through the Batch API beta.",
                  "Anthropic says it performs at the level of Claude Fable 5.1 on most work and costs 40% less than Opus 5 on typical workloads at default settings, from lower prices plus fewer tokens per task.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "$4 input and $20 output per Mtok, down from $5 and $25 on Opus 5. Cache reads $0.20 (60% below Opus 5), cache writes $5 for 5 minutes or $8 for 1 hour, Batch 50% off, fast mode $8 and $40.",
                  "Cache reads at one twentieth of fresh input make resending a long, stable prefix 95% cheaper than sending it fresh, so append-only agent prompts benefit most.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "Terminal-Bench 4.0 66.4% vs 55.8% for Fable 5.1 and 52.3% for Opus 5; FrontierCode v1.1 54.4% vs 50.3% and 48.0%; CursorBench 4.0 57.8% vs 51.8% and 46.6%; GDPval-AA v2.1 1846 vs 1735 Elo for Fable 5.1. All vendor-run.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "Adaptive thinking is always on and cannot be disabled; control depth with effort, which defaults to medium.",
                  "Forced tool use now returns an error, so integrations that force a specific tool call fail on this model.",
                  "Thinking blocks are tied to the model and conversation, the computer_20251124 tool version is rejected on the Claude API and Google Cloud, and text between tool calls moves into thinking blocks, which are empty at the default display setting, so UIs that stream progress between tool calls can go quiet.",
                ],
              },
            ],
            source: { label: "Anthropic", url: "https://www.anthropic.com/claude-opus-5-5" },
          },
          {
            title: "GPT-6 Sol and Luna: at least half off GPT-5.6 prices",
            parts: [
              {
                label: "New release",
                bullets: [
                  "Sept 22: gpt-6-sol and gpt-6-luna in the API (Responses and Chat Completions, text and image input), Codex and ChatGPT. GPT-6 Astra remains the top model; these two push cost efficiency.",
                  "Sol has a 1.05M-token context, 128K max output, and reasoning effort from none to max.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "Sol $2 input and $10 output per Mtok, half of GPT-5.6 Sol's $4 and $20. Luna $0.10 and $0.50, down from $0.20 and $1.20.",
                  "Sol bills cached input at $0.20 (10% of input) and cache writes at 1.25x input. Prompts over 272K input tokens pay 2x input and 1.5x output on the whole request.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "DeepSWE v1.1: Sol 68.8% at max effort, Luna 66.6%. OSWorld 2.0 offline: Sol 60.5% at xhigh. Agents' Last Exam: Sol 56.4% at max.",
                  "OpenAI's cost claim, unverified: on AutomationBench, Sol at xhigh beats Claude Opus 5 at max effort at 9% of its cost per task.",
                ],
              },
              {
                label: "Deployment profile",
                bullets: [
                  "The 272K threshold is the line to design around: a request that crosses it pays the multiplier on every token, not just the excess, so trim or summarize context before the boundary.",
                  "Luna lands within 2.2 points of Sol on DeepSWE v1.1 (66.6% vs 68.8%) at one twentieth of the price, so test it before defaulting to Sol for coding agents.",
                ],
              },
            ],
            source: { label: "OpenAI", url: "https://openai.com/index/introducing-gpt-6-sol-and-luna/" },
          },
        ],
      },
      {
        header: "// AGENTIC SYSTEMS",
        intro: "One result this week, aimed at the failure that makes self-improving harnesses look better than they are.",
        items: [
          {
            title: "RRSI: regularize harness self-improvement or it memorizes the benchmark",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Google Research (arXiv 2609.24972, Sept 21, code released) targets automated harness evolution: loops that propose and select edits to the prompts, control flow, tools, memory and context management around a frozen model.",
                  "Across eight benchmarks in coding, agentic workspace and engineering design: up to 14.1 points on the split it evolves against, up to 4.7 points on five out-of-distribution benchmarks, and a harness that runs on 30% fewer policy tokens than unregularized evolution.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "The failure being fixed: recursive harness edits memorize the training tasks, giving large in-distribution gains that shrink or vanish out of distribution.",
                  "The proposer gets a temporally annealed budget on how many edits one candidate can bundle, and evolution history steers it toward unexplored trajectories.",
                  "The selector adds a critic that screens out benchmark-specific proposals and a pruner that removes changes that are too small, too expensive, or no longer useful.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Up to 14.1 in distribution against up to 4.7 out of distribution is the honest spread: even with regularization, most of the gain is specific to the benchmark. Ask for out-of-distribution numbers on any evolved harness.",
                  "The token saving comes with the regularization, not at its expense: the constrained harness is both more general and cheaper to run.",
                  "Pairs with last week's component-level harness ablation: harness gains are real but narrower than headline numbers suggest.",
                ],
              },
            ],
            source: { label: "arXiv 2609.24972", url: "https://arxiv.org/abs/2609.24972" },
          },
        ],
      },
    ],
    watching: [
      { text: "Whether vLLM moves to FlashInfer 0.7.0. v0.30.0 pins flashinfer-python 0.6.18.post1, so MoELayer, expert-parallel MoE and the Autotuner v2 cache reach vLLM users only after a dependency bump. Third week on this list in some form.", source: { label: "vLLM v0.30.0 requirements", url: "https://github.com/vllm-project/vllm/blob/v0.30.0/requirements/cuda.txt" } },
      { text: "Whether MRV2 sequence parallelism lands before MRV1 is removed in v0.32. The DeepSeek-V4 sequence parallelism PR is still open, and v0.30.0 added a new MRV1 fallback for the 'all' Mamba cache mode.", source: { label: "vLLM PR #46789", url: "https://github.com/vllm-project/vllm/pull/46789" } },
      { text: "Whether SGLang's branching-point radix caching gets measured on anything besides DeepSeek-V4-Flash. Still one model and one fan-out pattern. Second week on this list.", source: { label: "SGLang PR #34565", url: "https://github.com/sgl-project/sglang/pull/34565" } },
    ],
  },
  {
    date: "2026-09-20",
    range: "September 14 to September 20, 2026",
    tldr: [
      "Watchlist: MRV2 gaps did not close in the stated 2-3 weeks (sequence parallelism still open, so it still falls back to MRV1). FlashInfer still has no stable v0.7.0; rc3 cut Sept 16, vLLM keeps pinning 0.6.18. Navier-Stokes remains unverified and the Clay Institute has not accepted it.",
      "DeepSeek's V4.1-Flash tech report gives the mechanism behind last week's model: 890 bytes/token of HBM-resident KV cache, about 1/4 of V4-Flash, from CSA2 cross-layer reuse plus FP4 KV. Roughly a 4x concurrency multiplier for KV-bound agent serving.",
      "Post-training had two real results. SP3O identifies Value Flattening, a systematic PPO critic failure, and fixes it by supervising only three well-separated states per response. BATON shows credit assignment and batch aggregation are orthogonal axes on top of GRPO.",
      "Low-bit went three directions at once: VC-Attention attacks the softmax bottleneck for 1.46-1.59x attention speedup on Blackwell, Edge0 streams a 35B MoE from SSD at 20 tok/s in 3GiB, and PrismML's ternary Bonsai 2 27B holds 98.2% aggregate in 5.9GB.",
      "SGLang v0.5.20 is the upgrade to plan: branching-point radix caching takes hit rate 43.8% to 60.8% and TTFT 1.57s to 1.07s, RL sampling masks add 52% decode throughput at batch 64, and CUDA 12 wheels are gone.",
    ],
    sections: [
      {
        header: "// POST-TRAINING AND RL",
        intro: "Two papers this week attack the same blind spot from opposite ends: how credit actually reaches the parameters in policy optimization.",
        items: [
          {
            title: "SP3O: PPO critics are systematically too flat, and three states per response fixes it",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "Shanghai AI Laboratory names a failure mode in PPO critics they call Value Flattening (arXiv 2609.18708, Sept 16, code released).",
                  "True state values estimated from Monte Carlo continuations swing sharply across intermediate states, while the critic's predictions stay comparatively flat.",
                  "Reproduced in a controlled FrozenLake environment, where it gets worse as the state space grows.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "The critic in PPO estimates expected return from a state, and its job is variance reduction on the policy update. A flat critic silently stops doing that job.",
                  "Two causes identified: an implicit variance penalty inside the critic loss, and redundant updates from temporally correlated states whose gradients look nearly identical.",
                  "SP3O (Sparse Proximal Policy Optimization) applies the value loss to only a few well-separated states per response rather than every token position, which removes the redundancy and the implicit penalty together.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "Three supervised states per response is enough to mitigate the effect on Qwen3-Base, with consistent policy gains across model sizes and evaluation suites.",
                  "If you run PPO rather than GRPO, this is a cheap diagnostic: sample Monte Carlo continuations at several intermediate states and compare the spread against your critic's predictions. A flat critic is a bug you can measure today.",
                  "This is the PPO-side counterpart to BATON below. Both say the default per-token treatment of a trajectory is what is broken, not the objective.",
                ],
              },
            ],
            source: { label: "arXiv 2609.18708", url: "https://arxiv.org/abs/2609.18708" },
          },
          {
            title: "BATON: credit assignment and batch aggregation are separate axes",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "arXiv 2609.19830 (Sept 17) argues agent RL conflates two independent decisions: how feedback inside one trajectory reaches the actions, and how whole trajectories are weighted against each other in a batch.",
                  "Evaluated on ALFWorld, WebShop, and SearchQA with both GRPO and GiGPO underneath. Both axes give gains alone; the combination is strongest across model scales.",
                ],
              },
              {
                label: "Mechanism",
                bullets: [
                  "GRPO computes advantages by comparing responses within a sampled group rather than against a learned critic, which is why it needs no critic network. It was designed for single-turn generation.",
                  "Applied to agents, one scalar reward gets smeared across every token of a multi-step trajectory, and long trajectories contribute more gradient mass just by being long.",
                  "Bayesian Feedback Attribution builds a feedback-conditioned posterior over sampled actions, asking which were likely responsible rather than assigning uniform credit.",
                  "Trajectory Mass Normalization gives each complete trajectory equal optimization mass regardless of token length, so a 40-step trajectory stops dominating a 5-step one.",
                ],
              },
              {
                label: "What to change in your pipeline",
                bullets: [
                  "If you run GRPO on agent trajectories you probably have a length-normalization bug, not a hyperparameter problem: token-level normalization is the default and silently upweights the long, flailing rollouts.",
                  "TMN is a small change to the loss reduction, testable in an afternoon. It is the half of BATON that costs nothing to try.",
                  "Read the benchmarks skeptically: short-to-medium-horizon environments with clean rewards. Hold a plain GRPO baseline with matched seeds, per the DataFlex-RL null result from two weeks ago.",
                ],
              },
            ],
            source: { label: "arXiv 2609.19830", url: "https://arxiv.org/abs/2609.19830" },
          },
        ],
      },
      {
        header: "// INFERENCE AND SERVING",
        intro: "The week's center of gravity: one tech report explaining a KV cache result, two engine releases, and a kernel that picks its own schedule.",
        items: [
          {
            title: "Update: the DeepSeek-V4.1-Flash report explains where the KV cache went",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Tech report for last week's model (arXiv 2609.19969, Sept 17). The release note claimed 1/4 the HBM and 1/8 the SSD without saying how; this supplies the mechanism.",
                  "552B-backbone multimodal MoE, 1M context, Causal Encoder-Decoder activating 16B params/token on decode and 8B on prefill. Pretrained on 45T multimodal tokens.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Two compressions stack. CSA2 adds cross-layer KV reuse: layers share one compressed cache instead of each storing its own K/V, so per-token footprint stops scaling with depth.",
                  "That shared cache is stored in FP4 rather than FP8 or BF16, taking another 2-4x off bytes per entry. 890 bytes/token is the product of both.",
                  "SWA Bounded Replay handles the SSD-resident persistent cache: sliding-window attention means each token attends to a fixed recent window, so the engine keeps just enough state to recompute that window instead of persisting full history. That is the 1/8.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "890 bytes/token is the number to size capacity against: about 890MB of HBM for one fully extended 1M-context sequence.",
                  "The same HBM budget that held N concurrent V4-Flash sequences holds roughly 4N. Agent serving is usually KV-capacity-bound, so that is close to a 4x concurrency win before any kernel work.",
                  "The 8x cut to persistent cache is what makes keeping prefix caches across agent turns affordable, which is what makes DeepSeek's 50x cache-hit discount real rather than theoretical.",
                  "Generalizable: cross-layer KV sharing and low-precision KV storage are orthogonal and compose multiplicatively. Evaluate them as two levers, not one.",
                ],
              },
            ],
            source: { label: "arXiv 2609.19969", url: "https://arxiv.org/abs/2609.19969" },
          },
          {
            title: "SGLang v0.5.20: branching-point prefix caching and RL sampling masks",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Sept 18, 713 PRs from 237 contributors. Branching-point radix caching, RL sampling masks, a CPU-only scheduler simulator, a large ROCm loading fix, DeepSeek-V4 kernels on Blackwell and RTX PRO 6000, Intel XPU images.",
                  "New models: GLM-5.3-Flash, Hy4-Preview, Qwen3.8-Flash-Next, K2 Horizon.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "The radix tree is a trie over token sequences letting requests sharing a prefix reuse KV blocks. Sliding-window attention keeps only a bounded recent window, so when requests fork from a shared prompt that window state was recomputed per branch. Caching it at the fork lets branches reuse it.",
                  "Sampling masks solve a different problem: replaying a rollout means reconstructing exactly which tokens the sampler could draw from, bitwise. return_sampling_mask returns the token support and the sampled token's log-probability directly, so the trainer replays instead of reconstructing.",
                  "The simulator runs the real scheduler and caches on CPU with a latency predictor standing in for the forward pass, within about 6% on TTFT and 0.05pp on prefix reuse.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Branching-point caching: 43.8% to 60.8% token hit rate and 1.57s to 1.07s TTFT on DeepSeek-V4-Flash, a 32% latency cut for any fan-out-from-one-prompt workload, which is most agent and RAG serving.",
                  "Sampling masks under overlap scheduling give 17% higher decode throughput at batch 1 and 52% at batch 64 on Qwen3-8B. With vLLM's sharded weight sync in v0.29.0, RL rollout cost has dropped materially in two weeks.",
                  "ROCm loading: GLM-5.2 at TP4 on 4x MI355X goes 505.7s to 40.4s, 12.5x, which changes whether MI355X is viable for rapid iteration. On RTX PRO 6000, DeepSeek-V4-Flash decode TPOT goes 36.1ms to 10.5ms at batch 1.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "v0.5.19 was the last release with -cu12x wheels and images. If you are still on CUDA 12 you are pinned there.",
                  "Prefill context parallelism v1 is removed; the strategy-based path is now the only one, and prefill CP is rejected on HIP, NPU, and MUSA until ported.",
                  "Quieter but easy to miss: /v1/responses drops in-memory retention unless started with --enable-response-store, so retrieval and previous_response_id chaining return 400 without it, and PD deployments cannot enable it at all.",
                ],
              },
            ],
            source: { label: "SGLang v0.5.20", url: "https://github.com/sgl-project/sglang/releases/tag/v0.5.20" },
          },
          {
            title: "VC-Attention: the softmax, not the matmul, is the low-bit bottleneck",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "arXiv 2609.15810 (Sept 14, Nunchux AI with CMU and MIT authors), a training-free low-bit attention framework for Diffusion Transformers.",
                  "Implemented for B200, B300, H200, RTX PRO 6000, and RTX 5090, and evaluated on Wan2.2, LongCat-Video, HunyuanVideo-1.5, and MiniMax-H3.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "Two separate problems. Accuracy is limited by value outliers: a block's quantization scale is set by its largest entries, so typical entries get squeezed into a narrow range. Prior work smooths queries and keys, but value outliers follow no fixed channel or spatiotemporal structure.",
                  "V-Smooth reorders value tokens by lightweight online clustering so tokens in a hardware block quantize well together, quantizes only the residual after subtracting the block mean, and restores that mean from the row sum online softmax already maintains.",
                  "Speed is limited by softmax: low-bit Tensor Cores accelerate only the two matmuls, so the high-precision exponential between them becomes the longest pipeline stage. ExpCast-FP8 maps log-domain scores straight to E4M3 codes with one fused multiply-add, removing the FP32 exponential and the format conversion.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "1.46-1.59x faster attention kernel than BF16 FlashAttention-4 on datacenter Blackwell and Hopper, and 2.3-3.6x on workstation cards, with end-to-end clip generation 1.13-1.19x and 1.36-1.70x faster respectively.",
                  "Training-free and composes with existing sparse attention, so it is additive to what you already run rather than a replacement.",
                  "The transferable insight is the diagnosis: once your matmuls are low-bit, the exponential becomes the critical path. If you are hand-tuning attention kernels, profile the softmax stage before optimizing the GEMMs further.",
                ],
              },
            ],
            source: { label: "arXiv 2609.15810", url: "https://arxiv.org/abs/2609.15810" },
          },
          {
            title: "Chord: an open W4A16 MoE kernel that picks its schedule from the shape",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Novita AI open-sourced Chord on Sept 15 (Apache-2.0), a W4A16 MoE CUDA operator for Kimi K2.x shapes, integrated through vLLM's existing Humming backend.",
                  "Per layer vs public Humming: 1.11-1.20x H200 EP8 prefill, 1.17-1.33x H200 TP8, 1.16-1.24x H200 EP8 decode, 1.81-2.15x B300 EP8 decode against an untuned default.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "W4A16 means 4-bit weights with 16-bit activations; group-32 scales means one shared scale per 32 weights, which keeps 4-bit usable without dynamic-range collapse.",
                  "The core insight: no single MoE schedule fits every request, and the deciding quantity is routed tokens per expert, not total token count, because padding and register pressure follow per-expert rows.",
                  "Below ~80 routed tokens/expert it keeps a baseline block search; above it sizes block_m around each expert's padded rows against a register ceiling.",
                  "Decode is a separate kernel: at a few rows per expert the WGMMA path is barrier-bound, so it swaps MMA operands and uses a semi-static tile schedule, 186us vs 216us at 9-15 tokens/expert.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "End to end on Kimi-K2.6 with 8xH200: mean TTFT down 8.6%, decode output throughput up 4.1% to 8.0% depending on batch size, with no accuracy regression on OCRBench or GSM8K.",
                  "Install and serve with --quantization humming, since Chord owns that import root. Do not co-install inclusionAI/humming, and select the backend explicitly because vLLM's automatic WNA16 priority may pick another.",
                  "Keep VLLM_HUMMING_USE_F16_ACCUM and VLLM_BATCH_INVARIANT off. That makes this incompatible with the batch-invariant determinism mode vLLM shipped in v0.29.0, which matters if you need reproducible evals.",
                  "Honest read: layer-level gains are real but end-to-end is single digits, and the 2.15x on B300 is against an untuned default because public Humming ships no SM100/SM103 tuning table.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-09-15-novita-chord-w4a16-moe" },
          },
          {
            title: "llama.cpp v0.4.1: loading flags collapse into one, plus a ternary MoE",
            parts: [
              {
                label: "What shipped",
                bullets: [
                  "Cut Sept 14. Adds Maple 20B-A1B (a ternary MoE on CPU), Tencent Hy 4 preview, and Spark2.5; adds Kimi-K3 recurrent-state rollback; refactors JSON schema handling; bumps ggml to v0.24.0.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "The removed flags were never orthogonal: memory-mapping, page-locking, and direct I/O are three points on one decision about how weights reach memory. --load-mode makes you pick the strategy outright.",
                  "Fixes MTP context KV cache allocation for DeepSeek2 and GLM-MoE. MTP is multi-token prediction, a speculative scheme needing its own KV region that was being sized wrong.",
                  "Fixes GDN normalization from max to rsqrt for affected Qwen, Kimi, and GLM models. Numerical correctness, not performance.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "The GDN fix matters more than its one-line entry suggests: if local Qwen, Kimi, or GLM output felt worse than the hosted version, this is a plausible cause. Re-run evals rather than blaming quantization.",
                  "--log-jsonl makes server logs machine-parseable without a regex layer, the quiet win for running llama.cpp as a service.",
                  "Speculative decoding after multimodal input was broken and is fixed, worth knowing if you ran a vision model with a draft model and silently got no speculation.",
                ],
              },
              {
                label: "Breaking changes",
                bullets: [
                  "--mmap, --mlock, and --direct-io are removed, folded into a single --load-mode. Anyone with these in a script, systemd unit, or Dockerfile breaks on upgrade, and they hide in operational config rather than application code. Grep before bumping.",
                  "Lazy tensor loading is now disabled by default on integrated GPUs, changing startup behavior on Strix Halo and similar parts.",
                ],
              },
            ],
            source: { label: "llama.cpp v0.4.1", url: "https://github.com/ggml-org/llama.cpp/releases/tag/v0.4.1" },
          },
        ],
      },
      {
        header: "// FOUNDATION MODEL RELEASES",
        intro: "Two releases pulling in opposite directions: one compressing a 27B into a laptop, one putting 600B behind an API.",
        items: [
          {
            title: "Ternary Bonsai 2 27B: low-bit compression that survives agent loops",
            parts: [
              {
                label: "New release",
                bullets: [
                  "PrismML released a ternary compression of Qwen3.8 27B on Sept 17 under Apache 2.0: 1.76 effective bits/weight, 5.9GB, 262K context, multimodal text and image.",
                  "Runs on NVIDIA GPUs via CUDA and Apple devices via MLX through custom low-bit kernels.",
                ],
              },
              {
                label: "Innovations",
                bullets: [
                  "Ternary constrains each weight to -1, 0, or +1, about 1.58 bits. The 1.76 figure accounts for FP16 group-wise scales, a shared multiplier per block that restores dynamic range.",
                  "Applied end to end across the language model rather than to selected layers, which is the part that usually breaks.",
                  "Retention gap against full precision closed from 95% in the first Bonsai generation to over 98% here.",
                ],
              },
              {
                label: "Benchmark evaluation",
                bullets: [
                  "98.2% of full-precision aggregate (83.9 vs 85.4) across reasoning, math, coding, instruction following, vision, and agentic tool use.",
                  "By capability: agentic and tool calling 77.57 vs 79.74, coding 81.58 vs 82.17, math 96.57 vs 97.06, instruction following 82.66 vs 81.25 (above baseline). Knowledge and reasoning takes the largest hit at 83.95 vs 86.66.",
                  "The agentic number is the one that matters. The standard objection to aggressive quantization is error compounding: 2% per-step degradation is invisible single-turn and fatal over 40 steps. A 2.2-point gap is the first low-bit result specific enough to argue against that.",
                ],
              },
              {
                label: "Deployment profile",
                bullets: [
                  "143 tok/s on RTX 5090, 46.8 on M5 Max. 5.9GB fits a 27B multimodal model on a 16GB laptop or one 24GB GPU with room for KV cache at real context.",
                  "0.714 mWh/token on a 4090, which PrismML puts at 40% better than a full-precision 8B. That is the number for always-on local inference.",
                  "Two caveats: it is a Qwen derivative, so licensing review covers both, and it needs PrismML's kernels rather than a drop-in GGUF. Budget the integration.",
                ],
              },
            ],
            source: { label: "PrismML", url: "https://prismml.com/news/bonsai-2-27b" },
          },
          {
            title: "Unconfirmed: StepFun ships a 600B agent model at $1 per Mtok input",
            parts: [
              {
                label: "New release",
                bullets: [
                  "Step 5 Preview: 600B total / 27B active sparse MoE for long-horizon agentic work, 1M context, native image input. Open weights scheduled for Oct 15.",
                  "Marked Unconfirmed: StepFun's own announcement and rate card could not be opened directly, and secondary reports disagree on whether launch was Sept 18 or Sept 20. Treat every number here as provisional.",
                ],
              },
              {
                label: "Innovations",
                bullets: [
                  "Standard agent-serving shape: low active fraction (27B of 600B, about 4.5%) keeps per-token compute near a mid-size dense model while total capacity stays frontier-scale.",
                  "Described as narrow-and-deep at 92 layers, which tends to help multi-step reasoning at the cost of harder pipeline-parallel serving.",
                  "1M context means long agent trajectories need no external memory machinery.",
                ],
              },
              {
                label: "Pricing and access",
                bullets: [
                  "Reported at $1.00/Mtok uncached input, $0.05 cached, $2.70 output including reasoning tokens. The 95% cache discount is the same lever DeepSeek pulls and implies the same discipline: build prompts append-only so the prefix stays stable.",
                  "Lands between DeepSeek-V4.1-Flash ($0.30/$1.20 peak) and the Western frontier tier, so the question is whether the agentic delta over Flash justifies roughly 3x input and 2.2x output.",
                  "The Oct 15 open-weights date matters more for self-hosting: a 600B/27B-active model with 1M context is serveable on one well-provisioned node at 4-bit.",
                ],
              },
            ],
            source: { label: "StepFun (official post, not directly retrievable)", url: "https://x.com/StepFun_ai/status/2101510462685003786" },
          },
        ],
      },
      {
        header: "// AGENTIC SYSTEMS",
        intro: "One paper this week, but it is the component-level harness ablation the field has been missing.",
        items: [
          {
            title: "Harness design for coding agents, component by component",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "arXiv 2609.20804 (Sept 17, Zoom Communications et al.) fixes the execution loop and varies three components independently: planning, action space, context management.",
                  "176 matched settings, four models, SWE-Bench Verified and Terminal-Bench 2.1, five context strategies across four context-window budgets.",
                ],
              },
              {
                label: "Method",
                bullets: [
                  "Most published comparisons swap whole harnesses at once, so you cannot tell whether a win came from better planning or better context trimming. Holding the loop constant isolates each component.",
                  "Trajectory-level analysis explains the deltas: context management extends trajectories without changing behavior, planning changes where trajectories stop, and the action space changes the granularity at which code is written.",
                ],
              },
              {
                label: "Impact vs prior work",
                bullets: [
                  "Context management earns its keep by preventing context-overflow failures, not by improving reasoning, so its value grows as the budget tightens and shrinks as windows grow.",
                  "Staging rule-based elision before LLM summarization is the most efficient strategy. Making elided content recoverable adds machinery models rarely invoke and buys no accuracy, which contradicts a lot of current harness engineering.",
                  "Planning shifts from accuracy scaffold on weak models to cost saver on strong ones. Review it on whether it removes verification turns, not on whether it lifts pass rate.",
                  "Your tool layer should be a function of the model: structured tools for a bash-fluent model are pure overhead, while bash-only cuts cost on command-line-centric tasks.",
                ],
              },
            ],
            source: { label: "arXiv 2609.20804", url: "https://arxiv.org/abs/2609.20804" },
          },
        ],
      },
      {
        header: "// OTHERS AND IMPORTANT DISCUSSIONS",
        intro: "Where the interesting argument was this week, and one training-infrastructure writeup worth copying.",
        items: [
          {
            title: "Edge0 serves a 35B MoE from SSD, and the comment thread is the real content",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "arXiv 2609.18063 (Sept 16, Edge0) streams a 35B MoE from SSD on a single 24GB machine at 20 tok/s inside 3GiB of peak active memory, within a few points of its fp16 teacher across five public benchmarks. Framework, checkpoints and adapters are open source.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "MoE inference on consumer hardware is bounded by weight bytes, not compute: a 35B-class model is 19.5GB at 4-bit, and sparsity shrinks compute per token, not the bytes you must hold.",
                  "Naive SSD offload fails because layer N+1's experts cannot be chosen until layer N's output exists, so reads start too late to hide behind compute.",
                  "A prerouter head predicts the next layer's routing one token ahead, and critically the prediction is consumed as the routing, so the staged expert set equals the routed set by construction.",
                  "An unmerged recovery LoRA trained on the student path pays back quality lost to int4 quantization and routing replacement.",
                ],
              },
              {
                label: "The discussion worth reading",
                bullets: [
                  "A commenter pushed hard on the obvious failure mode: does a wrong prediction stall decode to fetch the right experts, or push on with the wrong ones and eat a silent quality hit? They asked for the tail of the accuracy distribution, not the average.",
                  "The author's answer is that the prediction IS the routing, so by definition there is no mismatch and no stall. That is a real design choice, not a dodge, but it relocates the cost rather than removing it: quality now depends on the prerouter being a good router, which the recovery LoRA is there to patch.",
                  "Worth internalizing if you evaluate offloading engines: ask whether a system predicts-then-verifies or predicts-and-commits. The two have completely different tail behavior, and benchmark averages hide the difference.",
                ],
              },
            ],
            source: { label: "arXiv 2609.18063", url: "https://arxiv.org/abs/2609.18063" },
          },
          {
            title: "Training a 2.8T model's speculative drafter without owning the cluster",
            parts: [
              {
                label: "What's new",
                bullets: [
                  "vLLM published how it trained a DSpark draft model for Kimi K3 (2.8T params) on a GB300 NVL72 rack using the Speculators library (Sept 15).",
                  "Five layers, 5B params, eight proposed tokens per step. Single-stream interactivity goes from ~110 to ~435 tok/s/user on math reasoning, up to 3.5x output throughput at matched interactivity under load.",
                ],
              },
              {
                label: "How it works",
                bullets: [
                  "EAGLE-3 drafts autoregressively, so eight tokens cost eight sequential steps. DFlash predicts a whole block in one non-causal pass, but parallel positions cannot condition on each other and verification stops at the first rejection, which the paper calls suffix decay.",
                  "DSpark keeps the single parallel pass and adds two cheap heads: a Markov logit-bias head that adjusts each position's logits using the previously chosen token, and a confidence head that predicts acceptance so the scheduler trims suffixes when busy.",
                  "The reusable part is infrastructure. Drafters train on target-model hidden states, but vLLM's extraction path writes to disk from one node, which fails when the target needs several nodes just to fit. MooncakeHiddenStatesConnector streams hidden states over RDMA or TCP so training and inference scale independently.",
                ],
              },
              {
                label: "Impact (implementation)",
                bullets: [
                  "Acceptance: 4.11 tokens/round macro-average across nine domains, 6.42 on math, 4.96 HumanEval, 4.65 translation. Long context holds up at 5.31 accepted tokens/iteration on a 378K-token prompt.",
                  "Under load, 177 to 683 tok/s going 1 to 16 concurrent, with median TTFT up only 100ms (379 to 479). Quote that when someone claims speculative decoding collapses under concurrency.",
                  "Topology worth copying: three-node sets, two serving the target and one training, gave best throughput. Caveat: donated GB300 rack on CUDA 13.4 preview, so absolute numbers are a best case.",
                ],
              },
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-09-15-kimi-k3-dspark" },
          },
        ],
      },
    ],
    watching: [
      { text: "Whether SGLang's branching-point radix caching holds outside the DeepSeek-V4-Flash shared-prompt case it was measured on. One model, one fan-out pattern, and the mechanism is SWA-specific, so models without sliding-window attention should see nothing.", source: { label: "SGLang PR #34565", url: "https://github.com/sgl-project/sglang/pull/34565" } },
      { text: "Whether FlashInfer finally cuts a stable v0.7.0. rc3 published Sept 16 as a pre-release with 110 commits on main since, and at least one fix reported missing from the release branch. vLLM still pins 0.6.18. Second week on this list.", source: { label: "FlashInfer releases", url: "https://github.com/flashinfer-ai/flashinfer/releases" } },
      { text: "Whether SP3O's sparse value supervision reproduces outside Qwen3-Base and FrozenLake. Three supervised states per response is a strong claim, the code is public, and Value Flattening should be measurable in any PPO run you already have.", source: { label: "SP3O repo", url: "https://github.com/Dodojordi/SP3O" } },
    ],
  },
  {
    date: "2026-09-13",
    range: "September 7 to September 13, 2026",
    tldr: [
      "Watchlist resolution. vLLM's Kimi K3 Decode Context Parallelism work half-landed: v0.29.0 (Sept 9) ships K3 DCP with DSpark drafting and DCP partial prefix-cache hits, but as features, not the promised benchmark. Qwen3.8-27B still has no first-party Qwen Cloud API with native 1M context and built-in tools (fourth week open). No independent reproduction of the GLM-5.3-Flash claim surfaced (still open).",
      "DeepSeek-V4.1-Flash (Sept 10): 552B MoE on a new Causal Encoder-Decoder architecture, 8B active params on prefill and 16B on decode, 1M context, 384K max output, open weights. KV cache needs 1/4 the HBM and 1/8 the SSD of the prior generation. $0.30/$1.20 per Mtok peak, $0.15/$0.60 off-peak, cache-hit input $0.006 peak, a 50x cache-hit ratio.",
      "Gotcha in the same release: DeepSeek announced V4-Pro would be retired and routed to Flash at 04:00 UTC Sept 14, then reversed it on the pricing page without a dated note. If you built a migration around the Sept 10 release note, re-read the pricing reference before Monday.",
      "vLLM v0.29.0 (Sept 9) makes Model Runner V2 the default for all models and deprecates MRV1 for removal in v0.32. Ten architectures removed, PyAV video backend removed, the api_server module entrypoint deprecated. FlashInfer all-reduce is on by default and prefix-cache NONE_HASH is deterministic, so distributed KV cache users can stop pinning PYTHONHASHSEED.",
      "OpenAI published a Lean-formalized finite-time singularity proof for 3D Navier-Stokes (Sept 8) produced by roughly 10,000 concurrent agents on an unreleased internal model. The practitioner content is the token economics: 88 hours wall clock, 2.7M inter-agent messages, ~130B output tokens for Navier-Stokes alone, plus 17 hours of GPT-6 Astra for Lean verification.",
    ],
    sections: [
      {
        header: "// ACADEMIC RESEARCH",
        intro: "New methods and results from papers and labs: the techniques that tend to show up in production six months later.",
        items: [
          {
            title: "What a 10,000-agent swarm actually costs",
            whatsNew: [
              "On September 8, 2026, OpenAI published an analytical proof plus a Lean formalization showing the 3D incompressible Navier-Stokes equations can develop a finite-time singularity from smooth initial data under smooth forcing with finite energy, resolving statements C and D of the Clay Millennium Prize formulation. It was produced by a multi-agent system running on an internal model OpenAI describes as significantly more capable than GPT-6 Astra, in training since August 28. A September 10 update added findings from an investigation into whether user inputs could have influenced the result.",
            ],
            howItWorks: [
              "The orchestration is the part that generalizes, not the mathematics. Agents were split into communicating groups; the group that produced the result ran on the order of 10,000 concurrent agents, each with tool access to a cached copy of the internet and a code interpreter. Different groups were prompted with contradictory variants of the problem statement (proof variants A and B, disproof variants C and D), so the swarm hedged across outcomes instead of committing to one.",
              "When groups plateaued, Codex was used to consolidate the most useful intermediate results across groups and the consolidation was fed back as follow-up prompts, cross-pollinating otherwise isolated search trees. An easier warmup problem, unforced Euler regularity, was resolved first by about 100 agents over roughly 50 hours and then injected into the Navier-Stokes prompts as a seed. Lean is a proof assistant, so a formalization is machine-checkable and does not depend on human referees catching errors.",
            ],
            impact: [
              "The published token economics are the most reusable artifact. Across all attempted problems the agents sent 4.9 million messages and consumed roughly 300 billion output tokens; Navier-Stokes alone took 2.7 million messages and about 130 billion output tokens over 88 hours, with 17 more hours of GPT-6 Astra for Lean verification. At any public frontier output price that is a seven-figure inference bill for one result, which sets a realistic floor on what throwing a swarm at a problem costs.",
              "Three design choices transfer to ordinary agent systems: prompt disjoint groups with contradictory hypotheses rather than one shared objective; score with a cheap verifier the agents never see (Lean here) instead of trusting swarm confidence; and periodically consolidate cross-group intermediate results with a separate model rather than letting groups run isolated to completion.",
              "Treat the result itself as unrefereed: Alpoge (Anthropic) and Buckmaster (NYU) independently produced a Lean-verified forced-Euler blowup with an internal Anthropic model, and a Caltech/NVIDIA group posted an unforced self-similar Euler stability framework on Sept 9 (arXiv 2609.10860).",
            ],
            source: { label: "OpenAI", url: "https://openai.com/index/navier-stokes-solution/" },
          },
          {
            title: "ConvMem: long-context reasoning as a logarithmic tree",
            whatsNew: [
              "ConvMem (arXiv 2609.10441, submitted September 9, 2026) is a training-free framework for reasoning over contexts longer than the model's window. It replaces the sequential read-and-update memory loop used by MemAgent-style approaches with a hierarchical convolution, and reports better results than training-free baselines on RULER-HotpotQA and RULER-2WikiMultiHopQA without the out-of-distribution overfitting the authors observe in RL-trained memory agents.",
            ],
            howItWorks: "The framework treats an LLM prompted with a specific query as a convolutional kernel: the kernel slides over text segments emitting a summary each, then the summaries are convolved again, and so on up a tree. Because each level strides down the number of units, the path from raw text to answer is logarithmic in document length rather than linear, so a 100-segment document is roughly 7 hops deep instead of 100 steps long and error compounds 7 times instead of 100. Two borrowings from CNN design carry the weight: Configurable Strides control segment overlap so evidence straddling a boundary is not lost, and Skip Connections carry lower-level detail past intermediate summaries so a fact does not have to survive every compression step to reach the root. Multi-Kernel Convolution runs several query-specific kernels in parallel over the same text, each extracting a different semantic channel, so a multi-hop question is decomposed instead of being handled by one overloaded summarizer.",
            impact: [
              "The practical win is latency and cost structure as much as accuracy. Sequential memory agents are serial by construction: segment N+1 cannot start until segment N's memory update lands, so wall-clock time scales linearly with document length and you cannot batch. ConvMem parallelizes across both segments at a level and kernels within a level, so the work maps onto vLLM or SGLang as one wide batch per tree level with only log(N) synchronization barriers.",
              "Being training-free, it costs nothing to try against an existing endpoint, which is the relevant comparison against MemAgent-style approaches that need an RL run before you know whether they help on your data. The trade is total token spend: strided overlap plus multiple kernels reads more tokens than one linear pass, so this buys latency and robustness with tokens. Worth benchmarking if you run multi-hop retrieval over documents that exceed your context window and your current answer is to chunk it and hope.",
            ],
            source: { label: "arXiv 2609.10441", url: "https://arxiv.org/abs/2609.10441" },
          },
          {
            title: "Eight RLVR data-selection methods, none beats uniform sampling",
            whatsNew: [
              "Submitted September 5, 2026, two days outside this week's window, and included because it lands squarely on RL post-training data selection and was not covered in last week's digest. DataFlex-RL (arXiv 2609.06107) is a controlled platform comparing RLVR data policies under one fixed GRPO recipe.",
              "Across 13 configurations and 12 matched seeds on Qwen2.5-7B-Base over 12 math, logic, and science benchmarks, none of eight rollout-selection or reweighting methods achieved a paired 95% confidence interval excluding zero relative to plain uniform sampling, and none of three adaptive domain mixtures beat a fixed equal mixture at the same precision. A 12-seed extension on Llama-3.1-8B-Base found no consistent winner either.",
            ],
            howItWorks: [
              "RLVR is reinforcement learning from verifiable rewards, where a program checks the answer instead of a learned reward model scoring it. A data policy in this setting decides which sampled rollouts enter the gradient, how much weight each gets, and how much of each domain appears in the next batch. GRPO (Group Relative Policy Optimization) computes advantages by comparing responses within a sampled group rather than against a learned value critic, which is why it needs no critic network.",
              "The contribution is methodological control: identical GRPO hyperparameters, base checkpoint, and benchmark suite, 12 matched seeds per configuration, and paired confidence intervals instead of single-seed point comparisons. Uniform GRPO itself works fine, lifting domain-balanced average accuracy 7.76 percentage points over the untrained checkpoint. The finding is that the clever selection layer on top adds nothing measurable.",
            ],
            impact: [
              "Two things change if you build post-training pipelines. First, deprioritize rollout-filtering and reweighting engineering: if you planned difficulty-based filtering, advantage-magnitude reweighting, or an adaptive domain scheduler on top of GRPO, spend that time on reward quality, verifier coverage, or rollout count instead, and hold uniform sampling as a baseline you must actually beat with paired multi-seed intervals. Second, and more broadly useful, the paper quantifies benchmark-suite sensitivity by rescoring nine Qwen2.5-7B-Instruct runs under a math-heavy six-benchmark summary (five math benchmarks plus GPQA-Diamond, no logic benchmark) against the domain-balanced 12-benchmark summary.",
              "The two rankings are negatively correlated at -0.33. Dropping one domain from your eval suite can invert which checkpoint you ship. Fix the eval suite before comparing training recipes, and report seeds.",
            ],
            source: { label: "arXiv 2609.06107", url: "https://arxiv.org/abs/2609.06107" },
          },
        ],
      },
      {
        header: "// INDUSTRY PRACTICES",
        intro: "How teams are actually building, deploying, and buying: product and workflow shifts, pricing, and deployment gotchas.",
        items: [
          {
            title: "DeepSeek-V4.1-Flash: asymmetric architecture aimed at input-heavy agent traffic",
            whatsNew: [
              "DeepSeek released V4.1-Flash on September 10, 2026, with new API pricing effective 04:00 UTC the same day. It is a 552B-parameter multimodal MoE on a new Causal Encoder-Decoder architecture that activates only 8B parameters per token during prefill and 16B during decode. 1M context, 384K max output, native vision, thinking and non-thinking modes, tool calls, and both OpenAI-format and Anthropic-format endpoints. Weights and a technical report are on Hugging Face. DeepSeek states that new pre-training methods plus larger-scale RL post-training put it ahead of V4-Pro, its own prior flagship.",
            ],
            howItWorks: [
              "The asymmetry is the point. A standard decoder-only MoE activates the same parameter budget per token whether it is reading a 500K-token codebase or writing a 200-token answer. The Causal Encoder-Decoder split routes input tokens through a cheaper 8B-active encoder pass and charges the 16B-active decode cost only on generated tokens. Agent workloads are lopsided in exactly that direction, often 50:1 input-to-output or worse, so the cheaper side is the side that dominates the bill.",
              "The second lever is cache size: compared with the previous generation the KV cache needs 1/4 the HBM and 1/8 the SSD storage. Less HBM per sequence means more concurrent sequences per GPU at the same memory budget, and less SSD means cached prefixes are cheaper to persist across turns, which is where agent costs actually accumulate.",
            ],
            impact: [
              "At $0.30 per Mtok input on a cache miss and $1.20 output at peak, off-peak at exactly half ($0.15/$0.60), and cache-hit input at $0.006 peak or $0.003 off-peak, the cache-hit to cache-miss ratio is 50x. That makes prefix-cache discipline the single largest cost lever on this model: stable system prompts, stable tool schemas, append-only conversation construction so the prefix never shifts. Peak hours are 01:00-04:00 and 06:00-10:00 UTC Monday through Friday, so batch evals and offline pipelines belong outside those windows at half price.",
              "The concurrency limit is 2500 for deepseek-flash against 500 for deepseek-v4-pro, a 5x headroom difference that matters more than the price gap for parallel agent fleets. V4-Flash and V4-Flash-Vision-Exp are retired, with their legacy model names temporarily routing to V4.1-Flash at Flash rates. Open weights make self-hosting an option, though the tech report and a 2000-GPU deployment note suggest serving it well is not a weekend project.",
            ],
            source: { label: "DeepSeek API Docs", url: "https://api-docs.deepseek.com/news/news260910/" },
          },
          {
            title: "Update: DeepSeek reversed the V4-Pro retirement days after announcing it",
            whatsNew: [
              "The September 10 release note stated that starting 04:00 UTC on September 14, 2026, all deepseek-v4-pro requests would route to V4.1-Flash at Flash rates until V4.1-Pro launches, and that V4-Pro was being phased out. The pricing page now carries a footnote reversing this: DeepSeek will continue providing API services for V4-Pro after September 14 with billing unchanged. The two primary pages currently disagree.",
            ],
            howItWorks: [
              "Nothing technical, but the failure mode is worth naming. A forced model migration announced with a four-day notice period is exactly the kind of thing teams script around immediately: pinning the model string, rewriting evals against the replacement, adjusting cost forecasts. When the vendor reverses it, the reversal is published on a different page than the announcement and gets no dated news entry of its own, so anyone who read the release note and moved on never sees it.",
            ],
            impact: [
              "If you planned a V4-Pro migration for Monday September 14, it is no longer forced. V4-Pro stays at its current rates, $0.66/$1.98 per Mtok off-peak and $1.32/$3.96 peak, which is 4.4x the Flash price on input and 3.3x on output, with a 500-request concurrency limit against Flash's 2500. The operational lesson generalizes to every vendor you depend on: the pricing or models reference page is the authoritative surface, not the announcement blog.",
              "Diff the reference page on a schedule rather than subscribing to release notes, because retractions and quiet amendments land there and nowhere else.",
            ],
            source: { label: "DeepSeek API Docs, Models & Pricing", url: "https://api-docs.deepseek.com/quick_start/pricing" },
          },
          {
            title: "Sakana Fugu Max and Ultra v2: routing as the product, priced against single models",
            whatsNew: [
              "Sakana AI released Fugu Max and Fugu Ultra v2 on September 11, 2026. Both are the same orchestration architecture tuned to opposite ends of the cost-capability curve. Fugu Max is priced at $2 per Mtok input and $6 output, which Sakana says is 40-60% below Sonnet 5, GPT-5.6 Terra, and Kimi K3 on output. Both ship on an OpenAI-compatible API, and upgrading an existing Fugu deployment is a one-line parameter change.",
            ],
            howItWorks: [
              "Fugu is not a model, it is a router with a pool of models behind it, dispatching each task or sub-task to the cheapest pool member capable of solving it. That is why its price-performance point sits off the curve any single provider can reach. Fugu Max widens the pool with open-weights and specialized models including NVIDIA's Nemotron family through a Sakana-NVIDIA collaboration. Fugu Ultra v2 tunes the same router for peak quality on long-horizon work.",
              "The claim worth checking is that Ultra v2's pool excludes Fable 5, Fable 5.1, and GPT-6 Astra entirely, with a 2026-08-28 training cutoff, so its frontier-level scores are not a frontier model wearing a router.",
            ],
            impact: [
              "If you are hand-rolling a model router (cheap model first, escalate on low confidence), this is the commercial version of that pattern with a maintained pool, and at $2/$6 it is priced where a homegrown router's engineering cost stops being worth it.",
              "Reported numbers: Fugu Ultra v2 scores 48.3 on Chartography against Opus 5 at 27.3 and Fable 5 at 29.5, and 74.3 on DeepSWE; Fugu Max takes best overall on six benchmarks including Terminal Bench 2.1, GPQAD, AA-LCR and AutomationBench, and expands the cost-performance Pareto frontier on seven of ten. The procurement argument is the more durable one: a swappable pool means a single vendor deprecating a model, revoking access, or changing pricing does not break you, which is a live concern given DeepSeek's V4-Pro whiplash this same week.",
              "Two caveats before routing production traffic. The benchmark set is partly Sakana's own (SWEFish is internal), so reproduce on your evals. And a router adds a routing decision to every request while the post publishes no latency or TTFT numbers, so measure p50 and p95 against your current single-model baseline first.",
            ],
            source: { label: "Sakana AI", url: "https://sakana.ai/fugu-max-release/" },
          },
          {
            title: "A bottleneck-chasing method, with 3.14x to show for it",
            whatsNew: [
              "On September 10, 2026, the vLLM blog published a joint write-up from vLLM, AMD, and Embedded LLM engineers on what happened after day-0 MiniMax M3 support landed on AMD Instinct MI355X. On the SemiAnalysis InferenceX benchmark at concurrency 32, fixed-topology MXFP8 standard serving went from 109.1 to 342.4 output tokens/s/GPU, a 3.14x gain over the day-0 result. Median TTFT dropped from 1.46s to 0.67s and mean TPOT from 69.1ms to 22.1ms.",
            ],
            howItWorks: [
              "The contribution is the diagnostic loop, not any single kernel. The team frames optimization as five repeated questions: local shape analysis (is this kernel's tile shape wrong for the tensor it actually receives), repeated-work batching (is the same computation being redone per layer or per request), data movement audits (is time going to HBM traffic rather than math), fast-path verification (is the optimized code path actually taken, or is a silent fallback firing), and queue analysis (is the GPU idle waiting on the scheduler).",
              "Each answer removes one bottleneck and moves it elsewhere, so the loop repeats. TTFT is time to first token, dominated by prefill; TPOT is time per output token, dominated by decode. MXFP8 is a microscaling 8-bit float format where a shared scale factor covers a small block of values, giving better dynamic range than plain FP8 at the same bit width.",
            ],
            impact: [
              "The headline number is an argument against trusting day-0 benchmarks. A 3.14x throughput gap between the model runs and the model is tuned means any procurement or architecture decision made on launch-week numbers for a new model-hardware pair is measuring integration maturity, not hardware. If you are evaluating MI355X against Hopper or Blackwell, re-benchmark after the optimization wave rather than at launch.",
              "The fast-path verification step is the one most teams skip and the one that most often explains a mysterious 2x: serving stacks fall back silently when a shape, dtype, or head count is unsupported, and nothing in the logs says so. Instrument which kernel actually ran before profiling anything else.",
            ],
            source: { label: "vLLM blog", url: "https://vllm.ai/blog/2026-09-10-minimax-m3-mi355x" },
          },
        ],
      },
      {
        header: "// NEW FRAMEWORKS",
        intro: "Releases in the serving and runtime stack you build on: engines, kernels, and hardware support.",
        items: [
          {
            title: "vLLM v0.29.0: Model Runner V2 is the default, MRV1 is deprecated",
            whatsNew: [
              "vLLM v0.29.0 shipped September 9, 2026 with 594 commits from 277 contributors. Model Runner V2 is now the default for all models, completing a rollout that began with pooling models, and MRV1 is formally deprecated with removal targeted for v0.32. Ten deprecated architectures were removed (Arctic, Chameleon, Cheers, Fairseq2Llama, FireRedLID, GritLM, HCXVision, MPT, the RWForCausalLM and StableLMEpochForCausalLM aliases, and PrithviGeoSpatialMAE). FlexOlmo, Olmo3 and Hunyuan V1/VL now route through the Transformers modeling backend. The PyAV video decoder backend is gone; use OpenCV or Torchcodec.",
              "The python -m vllm.entrypoints.openai.api_server entrypoint is deprecated in favor of vllm serve.",
            ],
            howItWorks: [
              "The model runner takes a scheduled batch, lays out KV cache and attention metadata, runs the forward pass, and samples. MRV2 is the rewrite. Alongside becoming default it gained CUDA graph memory profiling for KV cache auto-sizing, batch-sharded sampling that cuts per-step logits memory by 1/TP (an 8-way tensor-parallel deployment holds one eighth the logits per step, which matters at large vocab and large batch), prompt embeds, extract_hidden_states speculation, padded FULL cudagraph dispatch for uniform decode under speculative decoding, and DP-sync skipping before EAGLE/MTP draft prefill.",
              "EAGLE and MTP are speculative decoding schemes where a small draft head proposes several tokens the full model then verifies in one pass. Separately, Mamba prefix caching gained internal prefill checkpoints worth a 9% to 25% TTFT improvement on hybrid state-space models.",
            ],
            impact: [
              "Test this one carefully rather than rolling forward blind. MRV2 does not yet support sequence parallelism, dual-batch overlap, elastic expert parallelism, custom logits processors, or certain speculative decoding methods; vLLM falls back to MRV1 automatically when those are configured and expects to close the gaps in two to three weeks. That silent fallback is the thing to check, because if you configure one of those features you are quietly still on a runner slated for removal in three releases, and MRV1-specific optimizations are no longer being accepted.",
              "Before upgrading: confirm your architecture is not among the removed ten, swap PyAV for Torchcodec if you decode video, change any python -m vllm.entrypoints.openai.api_server invocation to vllm serve, and log which runner actually initialized. If you serve Mamba or hybrid models the prefix-caching checkpoints are a free 9-25% TTFT win, but note that prefix_cache_retention_interval changed default from dense to 0 for SWA and SSM models and is now a CLI argument rather than an env var.",
            ],
            source: { label: "vLLM v0.29.0 release notes", url: "https://github.com/vllm-project/vllm/releases/tag/v0.29.0" },
          },
          {
            title: "vLLM v0.29.0, part two: sharded RL weight sync, and determinism gets cheap",
            whatsNew: [
              "The same release adds sharded_rdt, a peer-to-peer weight-sync backend where each inference worker pulls only its own tensor-parallel or expert-parallel slice over NIXL or Ray Direct Transport, plus rank-local IPC weight updates and sparse checkpoint-coordinate updates through native weight loaders. On the determinism side, per-architecture tuned batch-invariant matmul configs deliver roughly 3x faster decode kernels on RTX 4090D and H20, Blackwell autotuning cuts end-to-end latency 33.6%, MoE combine is deterministic under combined data and expert parallelism, and trace_decode_token_ids enables deterministic decode replay.",
            ],
            howItWorks: [
              "In online RL post-training the policy is updated on training GPUs and must be pushed to the inference GPUs generating rollouts, every step. The naive path broadcasts full weights, so every worker receives the whole model and discards most of it. sharded_rdt inverts this: each worker pulls only the slice its TP or EP rank owns, directly over the interconnect, so bytes moved scale with the shard rather than the model.",
              "Batch invariance is a separate problem: standard matmul kernels pick different reduction orders depending on batch shape, so the same prompt yields bitwise-different logits at batch size 1 versus 32, which breaks reproducibility and makes RL debugging miserable. Batch-invariant kernels fix the reduction order at a throughput cost, and this release tunes those kernels per architecture so the cost drops by roughly 3x on the named consumer and China-market SKUs.",
            ],
            impact: [
              "For anyone running GRPO or PPO-style post-training with vLLM as the rollout engine, weight-sync latency is usually a top-two bottleneck alongside rollout generation, and it worsens with scale because the naive broadcast is O(model size x workers). Sharded pull makes it O(model size) total. Combined with rank-local IPC updates and DeepSeek V4 mHC broadcast buffers now staying stable across weight sync, this is the most substantive RL-infrastructure change vLLM has shipped in months and directly cuts the wall-clock cost of a post-training run.",
              "On determinism: if you previously rejected batch-invariant mode because of the throughput hit, re-measure. Roughly 3x faster decode kernels on 4090D and H20 plus a 33.6% end-to-end latency cut from Blackwell autotuning changes the calculation for anyone who needs reproducible evals or bit-exact regression tests. One free win regardless: prefix-cache NONE_HASH is now deterministic by default, so distributed KV cache deployments no longer need to pin PYTHONHASHSEED across nodes.",
            ],
            source: { label: "vLLM v0.29.0 release notes", url: "https://github.com/vllm-project/vllm/releases/tag/v0.29.0" },
          },
          {
            title: "SGLang v0.5.19: beam search, DeepEP ElasticBuffer, LayerNorm sequence parallelism",
            whatsNew: [
              "Released September 5, 2026, two days before this week's window opens, and included because v0.5.18 was still the latest release at the time of last week's digest and this one went uncovered. SGLang v0.5.19 adds beam search, a DeepEP v2 ElasticBuffer all-to-all backend, LayerNorm sequence parallelism, a faster DSA prefill top-k kernel, an opt-in fused accept path for KDA models, and a persistent Lean attention kernel for AMD.",
            ],
            howItWorks: [
              "Beam search arrives via a beam_width request parameter returning the n best sequences instead of one sample; it runs alongside regular requests but does not yet compose with speculative decoding, disaggregation, DP attention, or HiCache. DeepEP is the expert-parallel all-to-all communication library for MoE models, and the new ElasticBuffer engine (--moe-a2a-backend deepep_v2, for DeepSeek-V3/V4 and Qwen3-MoE in FP8) uses fixed-size buffers, which is what lets decode run under CUDA graphs even across nodes, at performance on par with the classic backend.",
              "The --enable-layernorm-sp flag shards normalization itself across tensor-parallel ranks so each rank normalizes only its own share of prefill tokens rather than all of them. DSA is DeepSeek Sparse Attention, whose prefill top-k selection moves to a v2 kernel. KDA is the Kimi linear-attention variant, and SGLANG_OPT_KDA_FUSED_ACCEPT_STATE=1 fuses its speculative verify-and-commit step.",
            ],
            impact: [
              "The gains are individually small but they stack and most are one flag. LayerNorm SP takes 3.5% off Qwen3-8B prefill on H100 and 5.6% on B200, and the saving grows with TP degree, so it is worth more on wide deployments (dense Qwen3 only for now). DSA prefill top-k v2 is 1.3x to 1.8x faster on B200. The KDA fused accept path cuts MTP verify-and-commit time 45% to 63% on Kimi-Linear shapes with bit-identical output, the rare optimization you can enable without re-validating quality.",
              "The AMD story is the largest single gain: the persistent Lean attention kernel spreads long or uneven decode batches across all compute units instead of leaving many idle, worth up to 1.52x throughput and up to 3.62x lower inter-token latency on MI355X, and it self-enables where it helps (SGLANG_DISABLE_LEAN_ATTENTION=1 to disable). Evaluate the ElasticBuffer backend if you run cross-node MoE and have been forced into eager mode on decode.",
              "Container note: new ROCm 10 images ship for gfx942, gfx950 and gfx1250, ROCm 7.2.4 images move to Python 3.12 with torch 2.11 and triton 3.7, and a CUDA 13.4 container arrives for initial Rubin support.",
            ],
            source: { label: "SGLang v0.5.19 release notes", url: "https://github.com/sgl-project/sglang/releases/tag/v0.5.19" },
          },
        ],
      },
    ],
    watching: [
      { text: "Whether vLLM closes the Model Runner V2 feature gaps within the two to three weeks it stated on September 9. The list is sequence parallelism, dual-batch overlap, elastic expert parallelism, custom logits processors, and certain speculative decoding methods; until they land, configuring any of them silently falls back to MRV1, which is slated for removal in v0.32.", source: { label: "vLLM MRV2 gap tracker", url: "https://github.com/vllm-project/vllm/issues/47172" } },
      { text: "Whether the OpenAI Navier-Stokes proof survives independent mathematical review, and how priority settles against the Anthropic-assisted forced-Euler result from Alpoge and Buckmaster and the Caltech/NVIDIA unforced-Euler stability framework (arXiv 2609.10860, Sept 9). All three are unrefereed; the Lean formalizations narrow the dispute to whether the formalized statement is the Millennium Prize statement.", source: { label: "OpenAI Lean formalization", url: "https://github.com/openai/NavierStokesAndEuler" } },
      { text: "Whether FlashInfer cuts a stable v0.7.0 tag. The version bump PR went up for review September 3 and nightlies were building as of September 11, but v0.6.18 is still what vLLM v0.29.0 pins. The release brings MoE expert parallelism into serving engines via flashinfer.moe_ep with full CUDA-graph capture, so it is the next meaningful MoE-serving step for both vLLM and SGLang.", source: { label: "FlashInfer releases", url: "https://github.com/flashinfer-ai/flashinfer/releases" } },
    ],
  },
];
