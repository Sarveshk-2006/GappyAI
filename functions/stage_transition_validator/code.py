#input_type_name: TransitionInput
#output_type_name: TransitionOutput
#function_name: validate_transition

import os
import logging
import requests
from datetime import datetime
from pydantic import BaseModel

class TransitionInput(BaseModel):
    application_id: str
    old_status: str
    new_status: str

class TransitionOutput(BaseModel):
    is_valid: bool
    message: str

def validate_transition(ctx, data: TransitionInput) -> TransitionOutput:
    allowed_next = {
        "saved": ["applied", "rejected"],
        "applied": ["screening", "rejected"],
        "screening": ["interview", "rejected"],
        "interview": ["offer", "rejected"],
        "offer": ["rejected"],
        "rejected": []
    }
    
    old_status = data.old_status
    new_status = data.new_status
    app_id = data.application_id
    
    # If the transition is valid, log it and return success
    if new_status in allowed_next.get(old_status, []):
        log_msg = f"[{datetime.now().isoformat()}] Application {app_id} transitioned successfully: {old_status} -> {new_status}"
        logging.info(log_msg)
        print(log_msg)
        return TransitionOutput(is_valid=True, message=log_msg)
        
    # If transition is invalid, revert the database row and return error
    revert_msg = f"[{datetime.now().isoformat()}] Invalid transition {old_status} -> {new_status} for application {app_id}. Reverting."
    logging.warning(revert_msg)
    print(revert_msg)
    
    # Revert via API call
    api_url = os.environ.get("LEMMA_API_URL", "https://api.lemma.work")
    token = os.environ.get("LEMMA_API_KEY")
    pod_id = os.environ.get("LEMMA_POD_ID")
    
    if token and pod_id:
        url = f"{api_url}/v1/pods/{pod_id}/tables/applications/records/{app_id}"
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json"
        }
        try:
            res = requests.patch(url, headers=headers, json={"status": old_status})
            res.raise_for_status()
        except Exception as e:
            logging.error(f"Failed to revert status: {str(e)}")
            
    return TransitionOutput(is_valid=False, message=revert_msg)
