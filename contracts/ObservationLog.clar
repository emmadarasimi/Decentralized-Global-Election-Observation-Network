(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INVALID-ELECTION-ID u101)
(define-constant ERR-INVALID-OBSERVER u102)
(define-constant ERR-INVALID-CATEGORY u103)
(define-constant ERR-INVALID-DESCRIPTION-HASH u104)
(define-constant ERR-INVALID-TIMESTAMP u105)
(define-constant ERR-OBSERVATION-ALREADY-EXISTS u106)
(define-constant ERR-ELECTION-NOT-FOUND u107)
(define-constant ERR-OBSERVER-NOT-CERTIFIED u108)
(define-constant ERR-ELECTION-NOT-ACTIVE u109)
(define-constant ERR-INVALID-PHASE u110)
(define-constant ERR-INVALID-EVIDENCE-LINK u111)
(define-constant ERR-INVALID-SEVERITY u112)
(define-constant ERR-MAX-OBSERVATIONS-EXCEEDED u113)
(define-constant ERR-INVALID-UPDATE-REASON u114)
(define-constant ERR-OBSERVATION-NOT-FOUND u115)
(define-constant ERR-UPDATE-NOT-ALLOWED u116)
(define-constant ERR-INVALID-STATUS u117)
(define-constant ERR-INVALID-LOCATION u118)
(define-constant ERR-INVALID-VOTER-TURNOUT u119)
(define-constant ERR-INVALID-IRREGULARITY-COUNT u120)

(define-data-var next-observation-id uint u0)
(define-data-var max-observations-per-election uint u10000)
(define-data-var submission-fee uint u100)
(define-data-var admin-principal principal tx-sender)

(define-map observations
  uint
  {
    election-id: uint,
    observer: principal,
    category: (string-utf8 50),
    description-hash: (buff 32),
    timestamp: uint,
    phase: (string-utf8 20),
    evidence-link: (optional (string-utf8 256)),
    severity: uint,
    status: bool,
    location: (string-utf8 100),
    voter-turnout: uint,
    irregularity-count: uint
  }
)

(define-map observations-by-election
  uint
  (list 10000 uint)
)

(define-map observations-by-observer
  principal
  (list 100 uint)
)

(define-map observation-updates
  uint
  {
    update-category: (string-utf8 50),
    update-description-hash: (buff 32),
    update-timestamp: uint,
    updater: principal,
    reason: (string-utf8 200)
  }
)

(define-read-only (get-observation (id uint))
  (map-get? observations id)
)

(define-read-only (get-observation-updates (id uint))
  (map-get? observation-updates id)
)

(define-read-only (get-observations-for-election (election-id uint))
  (map-get? observations-by-election election-id)
)

(define-read-only (get-observations-for-observer (observer principal))
  (map-get? observations-by-observer observer)
)

(define-private (validate-election-id (id uint))
  (if (> id u0)
      (ok true)
      (err ERR-INVALID-ELECTION-ID))
)

(define-private (validate-observer (obs principal))
  (if (not (is-eq obs 'SP000000000000000000002Q6VF78))
      (ok true)
      (err ERR-INVALID-OBSERVER))
)

(define-private (validate-category (cat (string-utf8 50)))
  (if (or (is-eq cat "fraud") (is-eq cat "irregularity") (is-eq cat "smooth") (is-eq cat "turnout"))
      (ok true)
      (err ERR-INVALID-CATEGORY))
)

(define-private (validate-description-hash (hash (buff 32)))
  (if (is-eq (len hash) u32)
      (ok true)
      (err ERR-INVALID-DESCRIPTION-HASH))
)

(define-private (validate-timestamp (ts uint))
  (if (>= ts block-height)
      (ok true)
      (err ERR-INVALID-TIMESTAMP))
)

(define-private (validate-phase (ph (string-utf8 20)))
  (if (or (is-eq ph "pre-voting") (is-eq ph "voting") (is-eq ph "post-voting"))
      (ok true)
      (err ERR-INVALID-PHASE))
)

(define-private (validate-evidence-link (link (optional (string-utf8 256))))
  (match link l
    (if (<= (len l) u256)
        (ok true)
        (err ERR-INVALID-EVIDENCE-LINK))
    (ok true))
)

(define-private (validate-severity (sev uint))
  (if (<= sev u10)
      (ok true)
      (err ERR-INVALID-SEVERITY))
)

(define-private (validate-location (loc (string-utf8 100)))
  (if (<= (len loc) u100)
      (ok true)
      (err ERR-INVALID-LOCATION))
)

(define-private (validate-voter-turnout (turnout uint))
  (if (<= turnout u1000000)
      (ok true)
      (err ERR-INVALID-VOTER-TURNOUT))
)

(define-private (validate-irregularity-count (count uint))
  (if (<= count u1000)
      (ok true)
      (err ERR-INVALID-IRREGULARITY-COUNT))
)

(define-private (validate-update-reason (reason (string-utf8 200)))
  (if (<= (len reason) u200)
      (ok true)
      (err ERR-INVALID-UPDATE-REASON))
)

(define-private (is-election-active (election-id uint))
  (ok true)
)

(define-private (is-observer-certified (observer principal))
  (ok true)
)

(define-public (set-admin-principal (new-admin principal))
  (begin
    (asserts! (is-eq tx-sender (var-get admin-principal)) (err ERR-NOT-AUTHORIZED))
    (var-set admin-principal new-admin)
    (ok true)
  )
)

(define-public (set-max-observations-per-election (new-max uint))
  (begin
    (asserts! (is-eq tx-sender (var-get admin-principal)) (err ERR-NOT-AUTHORIZED))
    (var-set max-observations-per-election new-max)
    (ok true)
  )
)

(define-public (set-submission-fee (new-fee uint))
  (begin
    (asserts! (is-eq tx-sender (var-get admin-principal)) (err ERR-NOT-AUTHORIZED))
    (var-set submission-fee new-fee)
    (ok true)
  )
)

(define-public (submit-observation
  (election-id uint)
  (category (string-utf8 50))
  (description-hash (buff 32))
  (phase (string-utf8 20))
  (evidence-link (optional (string-utf8 256)))
  (severity uint)
  (location (string-utf8 100))
  (voter-turnout uint)
  (irregularity-count uint)
)
  (let (
        (next-id (var-get next-observation-id))
        (current-max (var-get max-observations-per-election))
        (obs-list (default-to (list) (map-get? observations-by-election election-id)))
      )
    (try! (validate-election-id election-id))
    (try! (validate-observer tx-sender))
    (try! (validate-category category))
    (try! (validate-description-hash description-hash))
    (try! (validate-timestamp block-height))
    (try! (validate-phase phase))
    (try! (validate-evidence-link evidence-link))
    (try! (validate-severity severity))
    (try! (validate-location location))
    (try! (validate-voter-turnout voter-turnout))
    (try! (validate-irregularity-count irregularity-count))
    (asserts! (is-ok (is-election-active election-id)) (err ERR-ELECTION-NOT-ACTIVE))
    (asserts! (is-ok (is-observer-certified tx-sender)) (err ERR-OBSERVER-NOT-CERTIFIED))
    (asserts! (< (len obs-list) current-max) (err ERR-MAX-OBSERVATIONS-EXCEEDED))
    (try! (stx-transfer? (var-get submission-fee) tx-sender (var-get admin-principal)))
    (map-set observations next-id
      {
        election-id: election-id,
        observer: tx-sender,
        category: category,
        description-hash: description-hash,
        timestamp: block-height,
        phase: phase,
        evidence-link: evidence-link,
        severity: severity,
        status: true,
        location: location,
        voter-turnout: voter-turnout,
        irregularity-count: irregularity-count
      }
    )
    (map-set observations-by-election election-id (append obs-list next-id))
    (map-set observations-by-observer tx-sender (append (default-to (list) (map-get? observations-by-observer tx-sender)) next-id))
    (var-set next-observation-id (+ next-id u1))
    (print { event: "observation-submitted", id: next-id })
    (ok next-id)
  )
)

(define-public (update-observation
  (obs-id uint)
  (update-category (string-utf8 50))
  (update-description-hash (buff 32))
  (reason (string-utf8 200))
)
  (let ((obs (map-get? observations obs-id)))
    (match obs
      o
        (begin
          (asserts! (is-eq (get observer o) tx-sender) (err ERR-NOT-AUTHORIZED))
          (try! (validate-category update-category))
          (try! (validate-description-hash update-description-hash))
          (try! (validate-update-reason reason))
          (map-set observations obs-id
            (merge o {
              category: update-category,
              description-hash: update-description-hash,
              timestamp: block-height
            })
          )
          (map-set observation-updates obs-id
            {
              update-category: update-category,
              update-description-hash: update-description-hash,
              update-timestamp: block-height,
              updater: tx-sender,
              reason: reason
            }
          )
          (print { event: "observation-updated", id: obs-id })
          (ok true)
        )
      (err ERR-OBSERVATION-NOT-FOUND)
    )
  )
)

(define-public (get-observation-count)
  (ok (var-get next-observation-id))
)

(define-public (check-observation-existence (id uint))
  (ok (is-some (map-get? observations id)))
)