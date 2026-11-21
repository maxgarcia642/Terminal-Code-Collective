# ADR-004 — Pre-committed retreat for the interactive tier

**Status:** Accepted · **Date:** 2026-08-26

## Context
Tier 3 exposes a PTY over a WebSocket to arbitrary users. This is a materially
harder security problem than batch submission, and the project has one
part-time developer. Risk register entry R5 records low confidence.

## Decision
Gate tier 3 behind authentication and a per-session quota. If its acceptance test
(G4: challenge 27, the stopwatch and the turtle clock running with live input,
under 5 s to first byte) fails **twice**, ship read-only, reduce to tiers 1–2,
and say so in the README.

Migration (S5) must not begin until G4 has passed.

## Rationale
Deciding what to abandon while looking at a working demo is harder than deciding
it in advance. Writing the retreat down now removes the negotiation later. The
first attempt ended by shipping presentation ahead of substance; the gate exists
to prevent the repeat.

## Consequences
The flagship programs may not run interactively in v1. That is an acceptable
outcome and is stated as one, rather than discovered as a disappointment.
