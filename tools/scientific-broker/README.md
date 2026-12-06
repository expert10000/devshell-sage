# Sage exact broker

`sage_broker.py` is the Sage-only local broker transport. `sage_exact_broker.py` verifies bounded requests and saved evidence, `sage_exact_profile.py` defines its profile, and `source_snapshot.py` captures Git source identity. The broker binds to loopback only. No mesh providers or mesh release code are packaged here.

Run the broker acceptance check with `tools/Run-Sage-Broker-Acceptance.ps1` after committing source changes. The broker's own verification is separate from desktop L3/L4/L5 qualifications; running the notebook or a broker route does not promote a release.
