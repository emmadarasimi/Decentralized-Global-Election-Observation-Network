import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV, buffCV, optionalCV, tupleCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_ELECTION_ID = 101;
const ERR_INVALID_OBSERVER = 102;
const ERR_INVALID_CATEGORY = 103;
const ERR_INVALID_DESCRIPTION_HASH = 104;
const ERR_INVALID_TIMESTAMP = 105;
const ERR_OBSERVATION_ALREADY_EXISTS = 106;
const ERR_ELECTION_NOT_FOUND = 107;
const ERR_OBSERVER_NOT_CERTIFIED = 108;
const ERR_ELECTION_NOT_ACTIVE = 109;
const ERR_INVALID_PHASE = 110;
const ERR_INVALID_EVIDENCE_LINK = 111;
const ERR_INVALID_SEVERITY = 112;
const ERR_MAX_OBSERVATIONS_EXCEEDED = 113;
const ERR_INVALID_UPDATE_REASON = 114;
const ERR_OBSERVATION_NOT_FOUND = 115;
const ERR_UPDATE_NOT_ALLOWED = 116;
const ERR_INVALID_STATUS = 117;
const ERR_INVALID_LOCATION = 118;
const ERR_INVALID_VOTER_TURNOUT = 119;
const ERR_INVALID_IRREGULARITY_COUNT = 120;

interface Observation {
  electionId: number;
  observer: string;
  category: string;
  descriptionHash: Uint8Array;
  timestamp: number;
  phase: string;
  evidenceLink: string | null;
  severity: number;
  status: boolean;
  location: string;
  voterTurnout: number;
  irregularityCount: number;
}

interface ObservationUpdate {
  updateCategory: string;
  updateDescriptionHash: Uint8Array;
  updateTimestamp: number;
  updater: string;
  reason: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class ObservationLogMock {
  state: {
    nextObservationId: number;
    maxObservationsPerElection: number;
    submissionFee: number;
    adminPrincipal: string;
    observations: Map<number, Observation>;
    observationsByElection: Map<number, number[]>;
    observationsByObserver: Map<string, number[]>;
    observationUpdates: Map<number, ObservationUpdate>;
  } = {
    nextObservationId: 0,
    maxObservationsPerElection: 10000,
    submissionFee: 100,
    adminPrincipal: "ST1TEST",
    observations: new Map(),
    observationsByElection: new Map(),
    observationsByObserver: new Map(),
    observationUpdates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  certifiedObservers: Set<string> = new Set(["ST1TEST"]);
  activeElections: Set<number> = new Set([1]);
  stxTransfers: Array<{ amount: number; from: string; to: string }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextObservationId: 0,
      maxObservationsPerElection: 10000,
      submissionFee: 100,
      adminPrincipal: "ST1TEST",
      observations: new Map(),
      observationsByElection: new Map(),
      observationsByObserver: new Map(),
      observationUpdates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.certifiedObservers = new Set(["ST1TEST"]);
    this.activeElections = new Set([1]);
    this.stxTransfers = [];
  }

  setAdminPrincipal(newAdmin: string): Result<boolean> {
    if (this.caller !== this.state.adminPrincipal) return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.adminPrincipal = newAdmin;
    return { ok: true, value: true };
  }

  setMaxObservationsPerElection(newMax: number): Result<boolean> {
    if (this.caller !== this.state.adminPrincipal) return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.maxObservationsPerElection = newMax;
    return { ok: true, value: true };
  }

  setSubmissionFee(newFee: number): Result<boolean> {
    if (this.caller !== this.state.adminPrincipal) return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.submissionFee = newFee;
    return { ok: true, value: true };
  }

  submitObservation(
    electionId: number,
    category: string,
    descriptionHash: Uint8Array,
    phase: string,
    evidenceLink: string | null,
    severity: number,
    location: string,
    voterTurnout: number,
    irregularityCount: number
  ): Result<number> {
    if (electionId <= 0) return { ok: false, value: ERR_INVALID_ELECTION_ID };
    if (this.caller === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_OBSERVER };
    if (!["fraud", "irregularity", "smooth", "turnout"].includes(category)) return { ok: false, value: ERR_INVALID_CATEGORY };
    if (descriptionHash.length !== 32) return { ok: false, value: ERR_INVALID_DESCRIPTION_HASH };
    if (!["pre-voting", "voting", "post-voting"].includes(phase)) return { ok: false, value: ERR_INVALID_PHASE };
    if (evidenceLink && evidenceLink.length > 256) return { ok: false, value: ERR_INVALID_EVIDENCE_LINK };
    if (severity > 10) return { ok: false, value: ERR_INVALID_SEVERITY };
    if (location.length > 100) return { ok: false, value: ERR_INVALID_LOCATION };
    if (voterTurnout > 1000000) return { ok: false, value: ERR_INVALID_VOTER_TURNOUT };
    if (irregularityCount > 1000) return { ok: false, value: ERR_INVALID_IRREGULARITY_COUNT };
    if (!this.activeElections.has(electionId)) return { ok: false, value: ERR_ELECTION_NOT_ACTIVE };
    if (!this.certifiedObservers.has(this.caller)) return { ok: false, value: ERR_OBSERVER_NOT_CERTIFIED };
    const obsList = this.state.observationsByElection.get(electionId) || [];
    if (obsList.length >= this.state.maxObservationsPerElection) return { ok: false, value: ERR_MAX_OBSERVATIONS_EXCEEDED };

    this.stxTransfers.push({ amount: this.state.submissionFee, from: this.caller, to: this.state.adminPrincipal });

    const id = this.state.nextObservationId;
    const observation: Observation = {
      electionId,
      observer: this.caller,
      category,
      descriptionHash,
      timestamp: this.blockHeight,
      phase,
      evidenceLink,
      severity,
      status: true,
      location,
      voterTurnout,
      irregularityCount,
    };
    this.state.observations.set(id, observation);
    this.state.observationsByElection.set(electionId, [...obsList, id]);
    const observerList = this.state.observationsByObserver.get(this.caller) || [];
    this.state.observationsByObserver.set(this.caller, [...observerList, id]);
    this.state.nextObservationId++;
    return { ok: true, value: id };
  }

  getObservation(id: number): Observation | null {
    return this.state.observations.get(id) || null;
  }

  updateObservation(id: number, updateCategory: string, updateDescriptionHash: Uint8Array, reason: string): Result<boolean> {
    const obs = this.state.observations.get(id);
    if (!obs) return { ok: false, value: ERR_OBSERVATION_NOT_FOUND };
    if (obs.observer !== this.caller) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (!["fraud", "irregularity", "smooth", "turnout"].includes(updateCategory)) return { ok: false, value: ERR_INVALID_CATEGORY };
    if (updateDescriptionHash.length !== 32) return { ok: false, value: ERR_INVALID_DESCRIPTION_HASH };
    if (reason.length > 200) return { ok: false, value: ERR_INVALID_UPDATE_REASON };

    const updated: Observation = {
      ...obs,
      category: updateCategory,
      descriptionHash: updateDescriptionHash,
      timestamp: this.blockHeight,
    };
    this.state.observations.set(id, updated);
    this.state.observationUpdates.set(id, {
      updateCategory,
      updateDescriptionHash,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
      reason,
    });
    return { ok: true, value: true };
  }

  getObservationCount(): Result<number> {
    return { ok: true, value: this.state.nextObservationId };
  }

  checkObservationExistence(id: number): Result<boolean> {
    return { ok: true, value: this.state.observations.has(id) };
  }
}

describe("ObservationLog", () => {
  let contract: ObservationLogMock;

  beforeEach(() => {
    contract = new ObservationLogMock();
    contract.reset();
  });

  it("submits an observation successfully", () => {
    const descHash = new Uint8Array(32).fill(0);
    const result = contract.submitObservation(
      1,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const obs = contract.getObservation(0);
    expect(obs?.electionId).toBe(1);
    expect(obs?.observer).toBe("ST1TEST");
    expect(obs?.category).toBe("fraud");
    expect(obs?.descriptionHash).toEqual(descHash);
    expect(obs?.phase).toBe("voting");
    expect(obs?.evidenceLink).toBe("ipfs://link");
    expect(obs?.severity).toBe(5);
    expect(obs?.location).toBe("Polling Station A");
    expect(obs?.voterTurnout).toBe(500);
    expect(obs?.irregularityCount).toBe(10);
    expect(contract.stxTransfers).toEqual([{ amount: 100, from: "ST1TEST", to: "ST1TEST" }]);
  });

  it("rejects invalid election id", () => {
    const descHash = new Uint8Array(32).fill(0);
    const result = contract.submitObservation(
      0,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_ELECTION_ID);
  });

  it("rejects uncertified observer", () => {
    contract.certifiedObservers.clear();
    const descHash = new Uint8Array(32).fill(0);
    const result = contract.submitObservation(
      1,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_OBSERVER_NOT_CERTIFIED);
  });

  it("rejects inactive election", () => {
    contract.activeElections.clear();
    const descHash = new Uint8Array(32).fill(0);
    const result = contract.submitObservation(
      1,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ELECTION_NOT_ACTIVE);
  });

  it("rejects invalid category", () => {
    const descHash = new Uint8Array(32).fill(0);
    const result = contract.submitObservation(
      1,
      "invalid",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_CATEGORY);
  });

  it("rejects invalid description hash", () => {
    const descHash = new Uint8Array(31).fill(0);
    const result = contract.submitObservation(
      1,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DESCRIPTION_HASH);
  });

  it("rejects max observations exceeded", () => {
    contract.state.maxObservationsPerElection = 0;
    const descHash = new Uint8Array(32).fill(0);
    const result = contract.submitObservation(
      1,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_OBSERVATIONS_EXCEEDED);
  });

  it("updates an observation successfully", () => {
    const descHash = new Uint8Array(32).fill(0);
    const updateHash = new Uint8Array(32).fill(1);
    contract.submitObservation(
      1,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    const result = contract.updateObservation(0, "irregularity", updateHash, "Correction needed");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const obs = contract.getObservation(0);
    expect(obs?.category).toBe("irregularity");
    expect(obs?.descriptionHash).toEqual(updateHash);
    const update = contract.state.observationUpdates.get(0);
    expect(update?.updateCategory).toBe("irregularity");
    expect(update?.updateDescriptionHash).toEqual(updateHash);
    expect(update?.updater).toBe("ST1TEST");
    expect(update?.reason).toBe("Correction needed");
  });

  it("rejects update for non-existent observation", () => {
    const updateHash = new Uint8Array(32).fill(1);
    const result = contract.updateObservation(99, "irregularity", updateHash, "Correction");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_OBSERVATION_NOT_FOUND);
  });

  it("rejects update by non-observer", () => {
    const descHash = new Uint8Array(32).fill(0);
    const updateHash = new Uint8Array(32).fill(1);
    contract.submitObservation(
      1,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateObservation(0, "irregularity", updateHash, "Correction");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("sets submission fee successfully", () => {
    const result = contract.setSubmissionFee(200);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.submissionFee).toBe(200);
    const descHash = new Uint8Array(32).fill(0);
    contract.submitObservation(
      1,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    expect(contract.stxTransfers).toEqual([{ amount: 200, from: "ST1TEST", to: "ST1TEST" }]);
  });

  it("rejects submission fee change by non-admin", () => {
    contract.caller = "ST3FAKE";
    const result = contract.setSubmissionFee(200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("returns correct observation count", () => {
    const descHash = new Uint8Array(32).fill(0);
    contract.submitObservation(
      1,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    contract.submitObservation(
      1,
      "smooth",
      descHash,
      "post-voting",
      null,
      2,
      "Polling Station B",
      600,
      5
    );
    const result = contract.getObservationCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks observation existence correctly", () => {
    const descHash = new Uint8Array(32).fill(0);
    contract.submitObservation(
      1,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    const result = contract.checkObservationExistence(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkObservationExistence(99);
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("rejects submission with invalid phase", () => {
    const descHash = new Uint8Array(32).fill(0);
    const result = contract.submitObservation(
      1,
      "fraud",
      descHash,
      "invalid",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PHASE);
  });

  it("rejects update with invalid reason length", () => {
    const descHash = new Uint8Array(32).fill(0);
    const updateHash = new Uint8Array(32).fill(1);
    contract.submitObservation(
      1,
      "fraud",
      descHash,
      "voting",
      "ipfs://link",
      5,
      "Polling Station A",
      500,
      10
    );
    const longReason = "a".repeat(201);
    const result = contract.updateObservation(0, "irregularity", updateHash, longReason);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_UPDATE_REASON);
  });

  it("sets max observations per election successfully", () => {
    const result = contract.setMaxObservationsPerElection(5000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.maxObservationsPerElection).toBe(5000);
  });

  it("rejects max observations change by non-admin", () => {
    contract.caller = "ST3FAKE";
    const result = contract.setMaxObservationsPerElection(5000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });
});