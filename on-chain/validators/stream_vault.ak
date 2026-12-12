use aiken/collection/list
use aiken/interval as iv
use aiken/interval.{Finite, IntervalBound}
use cardano/address.{VerificationKey, from_verification_key}
use cardano/assets.{from_lovelace, lovelace_of}
use cardano/transaction.{
  InlineDatum, Input, NoDatum, Output, OutputReference, Transaction, placeholder,
}

pub type VerificationKeyHash =
  ByteArray

pub type StreamDatum {
  sender: VerificationKeyHash,
  recipient: VerificationKeyHash,
  total_amount: Int,
  claimed_amount: Int,
  start_time: Int,
  end_time: Int,
  cliff_time: Int,
  cancelable: Bool,
}

pub type StreamRedeemer {
  Claim { amount: Int }
  Cancel
}

fn extract_lower_bound_ms(lower: IntervalBound) -> Option<Int> {
  when lower.bound_type is {
    Finite(ts) ->
      if lower.is_inclusive {
        Some(ts)
      } else {
        Some(ts + 1)
      }
    _ -> None
  }
}

fn validity_upper_ok(upper: IntervalBound, lower_ms: Int) -> Bool {
  when upper.bound_type is {
    Finite(ts) ->
      if upper.is_inclusive {
        ts >= lower_ms
      } else {
        ts > lower_ms
      }
    _ -> True
  }
}

pub fn vested_amount_at(datum: StreamDatum, now_ms: Int) -> Int {
  if now_ms < datum.cliff_time {
    0
  } else if now_ms >= datum.end_time {
    datum.total_amount
  } else if datum.end_time <= datum.start_time {
    datum.total_amount
  } else {
    let effective_now =
      if now_ms < datum.start_time {
        datum.start_time
      } else {
        now_ms
      }
    let elapsed = effective_now - datum.start_time
    let duration = datum.end_time - datum.start_time
    datum.total_amount * elapsed / duration
  }
}

fn signed_by(tx: Transaction, pkh: VerificationKeyHash) -> Bool {
  list.has(tx.extra_signatories, pkh)
}

fn find_own_input(tx: Transaction, out_ref: OutputReference) -> Option<Input> {
  list.find(tx.inputs, fn(input) { input.output_reference == out_ref })
}

fn extract_stream_datum(output: Output) -> Option<StreamDatum> {
  when output.datum is {
    InlineDatum(data) ->
      if data is d: StreamDatum {
        Some(d)
      } else {
        None
      }
    _ -> None
  }
}

fn lovelace_paid_to_pkh(outputs: List<Output>, pkh: VerificationKeyHash) -> Int {
  list.foldl(
    outputs,
    0,
    fn(o, acc) {
      if o.address.payment_credential == VerificationKey(pkh) {
        acc + lovelace_of(o.value)
      } else {
        acc
      }
    },
  )
}

validator stream_vault {
  spend(
    datum_opt: Option<StreamDatum>,
    redeemer: StreamRedeemer,
    out_ref: OutputReference,
    tx: Transaction,
  ) {
    expect Some(datum) = datum_opt
    expect Some(own_input) = find_own_input(tx, out_ref)
    let own_address = own_input.output.address
    let locked_lovelace = lovelace_of(own_input.output.value)

    expect Some(now_ms) = extract_lower_bound_ms(tx.validity_range.lower_bound)
    expect validity_upper_ok(tx.validity_range.upper_bound, now_ms)

    when redeemer is {
      Claim { amount } -> {
        let valid_sig = signed_by(tx, datum.recipient)
        let valid_amount = amount > 0

        let max_vested = vested_amount_at(datum, now_ms)
        let new_claimed = datum.claimed_amount + amount

        let within_vested = new_claimed <= max_vested
        let within_total = new_claimed <= datum.total_amount

        let remaining_locked = locked_lovelace - amount
        let is_fully_claimed = new_claimed == datum.total_amount

        let continuing_valid =
          if is_fully_claimed {
            remaining_locked >= 0
          } else {
            let continuing_outputs =
              list.filter(tx.outputs, fn(o) { o.address == own_address })
            when continuing_outputs is {
              [cont_out] -> {
                expect Some(cont_datum) = extract_stream_datum(cont_out)
                let cont_value_ok =
                  lovelace_of(cont_out.value) >= remaining_locked
                let datum_ok =
                  cont_datum.sender == datum.sender && cont_datum.recipient == datum.recipient && cont_datum.total_amount == datum.total_amount && cont_datum.claimed_amount == new_claimed && cont_datum.start_time == datum.start_time && cont_datum.end_time == datum.end_time && cont_datum.cliff_time == datum.cliff_time && cont_datum.cancelable == datum.cancelable
                cont_value_ok && datum_ok
              }
              _ -> False
            }
          }

        valid_sig && valid_amount && within_vested && within_total && remaining_locked >= 0 && continuing_valid
      }

      Cancel -> {
        let valid_sig = signed_by(tx, datum.sender)
        let is_cancelable = datum.cancelable

        let vested_now = vested_amount_at(datum, now_ms)
        let max_claimable_now =
          if vested_now > datum.claimed_amount {
            vested_now - datum.claimed_amount
          } else {
            0
          }

        let refund_to_sender = locked_lovelace - max_claimable_now

        let recipient_paid =
          if max_claimable_now > 0 {
            lovelace_paid_to_pkh(tx.outputs, datum.recipient) >= max_claimable_now
          } else {
            True
          }

        let sender_refunded =
          if refund_to_sender > 0 {
            lovelace_paid_to_pkh(tx.outputs, datum.sender) >= refund_to_sender
          } else {
            True
          }

        valid_sig && is_cancelable && locked_lovelace >= max_claimable_now && refund_to_sender >= 0 && recipient_paid && sender_refunded
      }
    }
  }

  else(_) {
    fail
  }
}

fn sample_datum() -> StreamDatum {
  StreamDatum {
    sender: #"11111111111111111111111111111111111111111111111111111111",
    recipient: #"22222222222222222222222222222222222222222222222222222222",
    total_amount: 100_000_000,
    claimed_amount: 0,
    start_time: 1_000,
    end_time: 5_000,
    cliff_time: 1_500,
    cancelable: True,
  }
}

fn make_tx(
  datum: StreamDatum,
  locked: Int,
  now_ms: Int,
  signers: List<VerificationKeyHash>,
  outputs: List<Output>,
) -> (OutputReference, Transaction) {
  let out_ref = OutputReference { transaction_id: #"aa", output_index: 0 }
  let script_addr =
    from_verification_key(
      #"99999999999999999999999999999999999999999999999999999999",
    )
  let own_input =
    Input {
      output_reference: out_ref,
      output: Output {
        address: script_addr,
        value: from_lovelace(locked),
        datum: InlineDatum(datum),
        reference_script: None,
      },
    }
  let tx =
    Transaction {
      ..placeholder,
      inputs: [own_input],
      outputs: outputs,
      validity_range: iv.after(now_ms),
      extra_signatories: signers,
    }
  (out_ref, tx)
}

test claim_mid_stream_success() {
  let d = sample_datum()
  let expected_claimed = 25_000_000
  let expected_rem = 75_000_000
  let script_addr =
    from_verification_key(
      #"99999999999999999999999999999999999999999999999999999999",
    )
  let cont_datum = StreamDatum { ..d, claimed_amount: expected_claimed }
  let cont_out =
    Output {
      address: script_addr,
      value: from_lovelace(expected_rem),
      datum: InlineDatum(cont_datum),
      reference_script: None,
    }
  let (out_ref, tx) =
    make_tx(d, 100_000_000, 3_000, [d.recipient], [cont_out])
  stream_vault.spend(Some(d), Claim { amount: expected_claimed }, out_ref, tx)
}

test fail_claim_before_cliff() {
  let d = sample_datum()
  let (out_ref, tx) = make_tx(d, 100_000_000, 1_400, [d.recipient], [])
  !stream_vault.spend(Some(d), Claim { amount: 1_000_000 }, out_ref, tx)
}

test fail_claim_exceeds_vested() {
  let d = sample_datum()
  let (out_ref, tx) = make_tx(d, 100_000_000, 3_000, [d.recipient], [])
  !stream_vault.spend(Some(d), Claim { amount: 60_000_000 }, out_ref, tx)
}

test fail_claim_tampered_datum() {
  let d = sample_datum()
  let script_addr =
    from_verification_key(
      #"99999999999999999999999999999999999999999999999999999999",
    )
  let tampered_datum = StreamDatum { ..d, total_amount: 999_000_000 }
  let cont_out =
    Output {
      address: script_addr,
      value: from_lovelace(75_000_000),
      datum: InlineDatum(tampered_datum),
      reference_script: None,
    }
  let (out_ref, tx) = make_tx(d, 100_000_000, 3_000, [d.recipient], [cont_out])
  !stream_vault.spend(Some(d), Claim { amount: 25_000_000 }, out_ref, tx)
}

test cancel_splits_vested_and_refunds_sender() {
  let d = sample_datum()
  let rec_out =
    Output {
      address: from_verification_key(d.recipient),
      value: from_lovelace(50_000_000),
      datum: NoDatum,
      reference_script: None,
    }
  let snd_out =
    Output {
      address: from_verification_key(d.sender),
      value: from_lovelace(50_000_000),
      datum: NoDatum,
      reference_script: None,
    }
  let (out_ref, tx) =
    make_tx(d, 100_000_000, 3_000, [d.sender], [rec_out, snd_out])
  stream_vault.spend(Some(d), Cancel, out_ref, tx)
}

test fail_cancel_by_non_sender() {
  let d = sample_datum()
  let (out_ref, tx) = make_tx(d, 100_000_000, 3_000, [d.recipient], [])
  !stream_vault.spend(Some(d), Cancel, out_ref, tx)
}

test fail_cancel_when_not_cancelable() {
  let d = StreamDatum { ..sample_datum(), cancelable: False }
  let (out_ref, tx) = make_tx(d, 100_000_000, 3_000, [d.sender], [])
  !stream_vault.spend(Some(d), Cancel, out_ref, tx)
}
