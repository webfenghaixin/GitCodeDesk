//! Reserved integration port for future optional Swarm / AI hooks.
//! V1 keeps this intentionally decoupled and offline-only.

#[allow(dead_code)]
pub trait IntegrationPort: Send + Sync {
    fn is_available(&self) -> bool {
        false
    }
}

#[derive(Default)]
pub struct NoopIntegration;

impl IntegrationPort for NoopIntegration {}
