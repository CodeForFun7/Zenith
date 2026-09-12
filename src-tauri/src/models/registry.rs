use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RegisteredModel {
    pub id: String,
    pub name: String,
    pub display_name: String,
    pub description: String,
    pub is_active: bool,
    pub size_display: String,
}

pub fn get_registered_models() -> Vec<RegisteredModel> {
    vec![
        RegisteredModel {
            id: "depth-v2".to_string(),
            name: "depth-anything-v2".to_string(),
            display_name: "Depth Anything V2".to_string(),
            description: "Official ViT-G (Giant) 1.3B checkpoint for monocular relative depth estimation.".to_string(),
            is_active: true,
            size_display: "5.03 GB".to_string(),
        },
        RegisteredModel {
            id: "depth-v3".to_string(),
            name: "depth-anything-v3".to_string(),
            display_name: "Depth Anything V3".to_string(),
            description: "Coming soon. Next-generation foundation model for high-resolution monocular depth.".to_string(),
            is_active: false,
            size_display: "1.8 GB".to_string(),
        },
        RegisteredModel {
            id: "depth-finetuned".to_string(),
            name: "depth-anything-finetuned".to_string(),
            display_name: "Depth Anything Fine-Tuned".to_string(),
            description: "Coming soon. Specialized model fine-tuned on geospatial and aerial orthophotos.".to_string(),
            is_active: false,
            size_display: "2.1 GB".to_string(),
        },
    ]
}

pub fn is_model_implemented(model_id: &str) -> bool {
    let normalized = crate::models::manifest::normalize_model_id(model_id);
    normalized == "depth-v2"
}
