const API_BASE_URL = 'http://localhost:8000/api';

export async function uploadDataset(file: File) {
  const formData = new FormData();
  formData.append('file', file);
  
  const response = await fetch(`${API_BASE_URL}/upload`, {
    method: 'POST',
    body: formData,
  });
  
  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.detail || 'Failed to upload dataset');
  }
  
  return response.json();
}

export async function getSamples() {
  const response = await fetch(`${API_BASE_URL}/samples`);
  if (!response.ok) {
    throw new Error('Failed to retrieve sample datasets');
  }
  return response.json();
}

export async function loadSample(name: string) {
  const response = await fetch(`${API_BASE_URL}/load_sample/${name}`);
  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.detail || 'Failed to load sample dataset');
  }
  return response.json();
}

export async function cleanDataset(
  datasetName: string,
  removeDuplicates: boolean,
  missingStrategy: string,
  handleOutliers: boolean
) {
  const formData = new FormData();
  formData.append('dataset_name', datasetName);
  formData.append('remove_duplicates', removeDuplicates.toString());
  formData.append('missing_strategy', missingStrategy);
  formData.append('handle_outliers', handleOutliers.toString());
  
  const response = await fetch(`${API_BASE_URL}/clean`, {
    method: 'POST',
    body: formData,
  });
  
  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.detail || 'Failed to clean dataset');
  }
  
  return response.json();
}

export async function sendChatMessage(message: string, datasetName: string) {
  const response = await fetch(`${API_BASE_URL}/chat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      message,
      dataset_name: datasetName,
    }),
  });
  
  if (!response.ok) {
    throw new Error('Failed to get response from AI Chat Analyst');
  }
  
  return response.json();
}

export async function exportReport(datasetName: string, format: string) {
  const formData = new FormData();
  formData.append('dataset_name', datasetName);
  formData.append('format', format);
  
  const response = await fetch(`${API_BASE_URL}/export_report`, {
    method: 'POST',
    body: formData,
  });
  
  if (!response.ok) {
    throw new Error('Failed to generate report export');
  }
  
  if (format === 'excel') {
    const blob = await response.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DataNova_AI_Report_${datasetName.split('.')[0]}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }
  
  return response.json();
}
