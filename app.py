import urllib.request
import xml.etree.ElementTree as ET
import re
from flask import Flask, render_template, jsonify

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def clean_html(raw_html):
    # Strip HTML tags
    cleantext = re.sub(r'<[^>]+>', '', raw_html)
    # Replace multiple spaces/newlines with single ones
    cleantext = re.sub(r'\s+', ' ', cleantext).strip()
    return cleantext

def fetch_and_parse_feed():
    try:
        # Fetch the XML feed
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        
        # Get namespace
        ns = ""
        if root.tag.startswith("{"):
            ns = root.tag.split("}")[0] + "}"
            
        entries = root.findall(f"{ns}entry")
        parsed_updates = []
        
        for entry in entries:
            date_str = entry.find(f"{ns}title").text
            updated_str = entry.find(f"{ns}updated").text
            entry_id = entry.find(f"{ns}id").text
            content_elem = entry.find(f"{ns}content")
            
            content_html = content_elem.text if content_elem is not None else ""
            
            # Split the entry content by <h3> tags to extract individual updates
            parts = re.split(r'<h3>(.*?)</h3>', content_html)
            
            # If there's text before the first <h3> (should be rare)
            first_part = parts[0].strip()
            if first_part and len(clean_html(first_part)) > 10:
                parsed_updates.append({
                    "date": date_str,
                    "updated": updated_str,
                    "type": "General",
                    "html": first_part,
                    "text": clean_html(first_part),
                    "id": f"{entry_id}#general"
                })
                
            for i in range(1, len(parts), 2):
                if i + 1 < len(parts):
                    update_type = parts[i].strip()
                    update_html = parts[i+1].strip()
                    
                    # Clean text representation
                    update_text = clean_html(update_html)
                    
                    # Generate a unique ID for this specific sub-update
                    type_slug = re.sub(r'\W+', '', update_type.lower())
                    sub_id = f"{entry_id}#{type_slug}_{i}"
                    
                    parsed_updates.append({
                        "date": date_str,
                        "updated": updated_str,
                        "type": update_type,
                        "html": update_html,
                        "text": update_text,
                        "id": sub_id
                    })
                    
        return parsed_updates, None
    except Exception as e:
        return [], str(e)

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/releases")
def get_releases():
    updates, error = fetch_and_parse_feed()
    if error:
        return jsonify({"status": "error", "message": error}), 500
    return jsonify({"status": "success", "data": updates})

if __name__ == "__main__":
    app.run(debug=True, port=5000)
