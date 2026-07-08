import React, { useState, useEffect } from 'react';

// Get variables from env or defaults
const API_KEY = import.meta.env.VITE_LEMMA_API_KEY || '';
const POD_ID = '019f1336-a8bd-73f2-b5be-f4d63dae0daa';
const API_URL = '/api';

const authHeaders = {
  'Authorization': `Bearer ${API_KEY}`,
  'Content-Type': 'application/json'
};

interface ApplicationRecord {
  id: string;
  company: string;
  role_title: string;
  jd_text?: string;
  jd_url?: string;
  status: 'saved' | 'applied' | 'screening' | 'interview' | 'offer' | 'rejected';
  applied_date?: string;
  source?: string;
  fit_score?: number;
  parsed_requirements?: {
    role_title?: string;
    seniority?: string;
    must_have_skills?: string[];
    nice_to_have_skills?: string[];
    summary?: string;
  };
  notes?: string;
}

const mockApplications: ApplicationRecord[] = [
  {
    id: "3fb09377-eeb8-49ba-8762-6586caaa7838",
    company: "Stripe",
    role_title: "Software Engineering Intern",
    status: "saved",
    fit_score: 72,
    applied_date: "2026-06-30",
    parsed_requirements: {
      role_title: "Software Engineering Intern",
      seniority: "Internship",
      must_have_skills: ["Python or Go", "REST APIs", "CS degree in progress"],
      nice_to_have_skills: ["Kubernetes", "Distributed systems"],
      summary: "Stripe is hiring a Software Engineering Intern to join their Payments team."
    },
    notes: "### Matching Strengths\n- CS degree in progress\n- Python REST API experience\n- Docker exposure\n\n### Gaps\n- No production experience\n- no Kubernetes\n- no distributed systems"
  },
  {
    id: "mock-002",
    company: "Google",
    role_title: "Product Manager Intern",
    status: "applied",
    fit_score: 85,
    applied_date: "2026-06-28",
    parsed_requirements: {
      role_title: "Product Manager Intern",
      seniority: "Internship",
      must_have_skills: ["Product thinking", "Data analysis", "Communication"],
      nice_to_have_skills: ["SQL", "User research"],
      summary: "Google is hiring a PM Intern to work on consumer products."
    },
    notes: ""
  },
  {
    id: "mock-003",
    company: "Microsoft",
    role_title: "Frontend Engineer",
    status: "screening",
    fit_score: 61,
    applied_date: "2026-06-25",
    parsed_requirements: {
      role_title: "Frontend Engineer",
      seniority: "Junior",
      must_have_skills: ["React", "TypeScript", "CSS"],
      nice_to_have_skills: ["Azure", "Accessibility"],
      summary: "Microsoft is hiring a Frontend Engineer for their Office team."
    },
    notes: ""
  }
];

const STATUS_COLUMNS: { key: ApplicationRecord['status']; label: string; color: string; dotColor: string }[] = [
  { key: 'saved', label: 'Saved', color: 'bg-slate-800/20 border-slate-700/50', dotColor: 'bg-slate-400 ring-4 ring-slate-400/10' },
  { key: 'applied', label: 'Applied', color: 'bg-blue-950/30 border-blue-900/50', dotColor: 'bg-blue-500 ring-4 ring-blue-500/10 shadow-sm' },
  { key: 'screening', label: 'Screening', color: 'bg-amber-950/30 border-amber-900/50', dotColor: 'bg-amber-500 ring-4 ring-amber-500/10 shadow-sm' },
  { key: 'interview', label: 'Interview', color: 'bg-violet-950/30 border-violet-900/50', dotColor: 'bg-violet-500 ring-4 ring-violet-500/10 shadow-sm' },
  { key: 'offer', label: 'Offer', color: 'bg-emerald-950/30 border-emerald-900/50', dotColor: 'bg-emerald-500 ring-4 ring-emerald-500/10 shadow-sm' },
  { key: 'rejected', label: 'Rejected', color: 'bg-rose-950/30 border-rose-900/50', dotColor: 'bg-rose-500 ring-4 ring-rose-500/10 shadow-sm' }
];

const VALID_TRANSITIONS: Record<ApplicationRecord['status'], ApplicationRecord['status'][]> = {
  saved: ['applied', 'rejected'],
  applied: ['screening', 'rejected'],
  screening: ['interview', 'rejected'],
  interview: ['offer', 'rejected'],
  offer: ['rejected'],
  rejected: []
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'board' | 'settings'>('board');
  const [selectedApp, setSelectedApp] = useState<ApplicationRecord | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [storedResume, setStoredResume] = useState<string>('');
  
  // Interactive candidate profile states
  const [fullName, setFullName] = useState<string>('');
  const [targetTitle, setTargetTitle] = useState<string>('');
  const [experienceYears, setExperienceYears] = useState<number>(3);
  const [location, setLocation] = useState<string>('');
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkill, setNewSkill] = useState<string>('');
  const [targetSalary, setTargetSalary] = useState<string>('');
  const [portfolioUrl, setPortfolioUrl] = useState<string>('');
  const [linkedInUrl, setLinkedInUrl] = useState<string>('');

  // Mobile states
  const [mobileStatusFilter, setMobileStatusFilter] = useState<ApplicationRecord['status']>('saved');

  // Form Inputs
  const [company, setCompany] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [jdText, setJdText] = useState('');
  const [jdUrl, setJdUrl] = useState('');
  const [source, setSource] = useState('');

  // Applications data state
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [isAppsLoading, setIsAppsLoading] = useState(false);
  const [appsError, setAppsError] = useState<Error | null>(null);

  // AI Orchestration progress state
  const [aiStep, setAiStep] = useState<'idle' | 'creating' | 'parsing' | 'scoring' | 'saving' | 'complete' | 'failed'>('idle');
  const [aiError, setAiError] = useState<string | null>(null);

  // Resume Advisor on-demand state
  const [isAdvisorLoading, setIsAdvisorLoading] = useState(false);
  const [advisorSuggestions, setAdvisorSuggestions] = useState<any | null>(null);

  // Load applications from datastore
  const fetchApplications = async () => {
    try {
      setIsAppsLoading(true);
      const response = await fetch(`${API_URL}/pods/${POD_ID}/datastore/tables/applications/records?limit=100`, {
        method: 'GET',
        headers: authHeaders
      });
      if (!response.ok) {
        throw new Error(`Failed to fetch applications: ${response.statusText}`);
      }
      const res = await response.json();
      // Extract records defensively
      const list = Array.isArray(res) ? res : (res.items || res.records || []);
      setApplications(list);
      setAppsError(null);
    } catch (err: any) {
      setAppsError(err);
    } finally {
      setIsAppsLoading(false);
    }
  };

  // Helper to run an agent via direct fetch calls and poll for completed status
  const runAgentAndWait = async (agentName: string, input: Record<string, any>) => {
    const messageStr = JSON.stringify(input);
    
    // 1. Create a conversation
    const convRes = await fetch(`${API_URL}/pods/${POD_ID}/conversations`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ agent_name: agentName })
    });
    if (!convRes.ok) {
      throw new Error(`Failed to create conversation: ${convRes.statusText}`);
    }
    const conversation = await convRes.json();
    const convId = conversation.id;

    // 2. Send message
    const msgRes = await fetch(`${API_URL}/pods/${POD_ID}/conversations/${convId}/messages`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ content: messageStr })
    });
    if (!msgRes.ok) {
      throw new Error(`Failed to send message: ${msgRes.statusText}`);
    }
    
    // 3. Poll the conversation status
    let attempts = 0;
    const maxAttempts = 60; // 120 seconds max (60 * 2s)
    while (attempts < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const statusRes = await fetch(`${API_URL}/pods/${POD_ID}/conversations/${convId}`, {
        method: 'GET',
        headers: authHeaders
      });
      if (!statusRes.ok) {
        throw new Error(`Failed to get conversation status: ${statusRes.statusText}`);
      }
      const currentConv = await statusRes.json();
      console.log('Poll iteration status:', currentConv.status);
      
      // Stop polling when it transitions out of 'running' or 'waiting'
      const status = currentConv.status ? currentConv.status.toUpperCase() : '';
      if (status !== 'RUNNING' && status !== 'CREATED' && status !== 'WAITING' && status !== 'PENDING') {
        break;
      }
      attempts++;
    }
    
    // Extra wait of 5 seconds after polling loop exits
    await new Promise((resolve) => setTimeout(resolve, 5000));
    
    // 4. Retrieve conversation messages to find the output text
    let messages: any[] = [];
    let messagesResult: any = null;
    let fetchAttempts = 0;
    const maxFetchAttempts = 20;

    while (fetchAttempts < maxFetchAttempts) {
      const msgsListRes = await fetch(`${API_URL}/pods/${POD_ID}/conversations/${convId}/messages?limit=100`, {
        method: 'GET',
        headers: authHeaders
      });
      if (!msgsListRes.ok) {
        throw new Error(`Failed to list messages: ${msgsListRes.statusText}`);
      }
      messagesResult = await msgsListRes.json();
      console.log('Raw result (fetch attempt ' + (fetchAttempts + 1) + '):', JSON.stringify(messagesResult, null, 2));
      messages = messagesResult.items || [];
      console.log('Messages (fetch attempt ' + (fetchAttempts + 1) + '):', JSON.stringify(messages, null, 2));

      const toolReturnMsgExists = messages.some(
        m => m.kind === 'TOOL_RETURN' && m.tool_name && (m.tool_name === 'final_result' || m.tool_name.includes('final_result'))
      );

      const lastMsg = messages[messages.length - 1];
      const lastIsAssistantText = lastMsg && lastMsg.role === 'assistant' && lastMsg.kind === 'TEXT' && lastMsg.text;

      if (toolReturnMsgExists || lastIsAssistantText) {
        break;
      }
      
      fetchAttempts++;
      if (fetchAttempts < maxFetchAttempts) {
        console.log('final_result message not found yet, waiting 3 seconds before retry...');
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
    
    // Locate the tool return message with final result
    const toolReturnMsg = [...messages].reverse().find(
      m => m.kind === 'TOOL_RETURN' && m.tool_name && (m.tool_name === 'final_result' || m.tool_name.includes('final_result'))
    );
    if (toolReturnMsg && toolReturnMsg.tool_result !== undefined && toolReturnMsg.tool_result !== null) {
      const res = toolReturnMsg.tool_result;
      if (typeof res === 'string') {
        try {
          return JSON.parse(res);
        } catch {
          return res;
        }
      }
      return res;
    }

    // Fall back to looking for a TEXT message where role === "assistant" and kind === "TEXT" and text is not null
    const assistantMsg = [...messages].reverse().find(
      m => m.role === 'assistant' && m.kind === 'TEXT' && m.text
    );
    if (assistantMsg && assistantMsg.text) {
      try {
        return JSON.parse(assistantMsg.text);
      } catch {
        return assistantMsg.text;
      }
    }

    throw new Error(`No output found from agent ${agentName}`);
  };

  // Load resume and applications on mount
  useEffect(() => {
    const resume = localStorage.getItem('user_resume_text') || '';
    setStoredResume(resume);
    
    setFullName(localStorage.getItem('user_profile_name') || 'Sarah Jenkins');
    setTargetTitle(localStorage.getItem('user_profile_title') || 'Senior Frontend Architect');
    setExperienceYears(parseInt(localStorage.getItem('user_profile_exp') || '5', 10));
    setLocation(localStorage.getItem('user_profile_location') || 'Remote / New York, NY');
    
    let parsedSkills = ['React', 'TypeScript', 'TailwindCSS', 'Next.js', 'System Design'];
    try {
      const savedSkills = localStorage.getItem('user_profile_skills');
      if (savedSkills) {
        parsedSkills = JSON.parse(savedSkills);
      }
    } catch (e) {
      console.error(e);
    }
    setSkills(parsedSkills);
    
    setTargetSalary(localStorage.getItem('user_profile_salary') || '$140,000/yr');
    setPortfolioUrl(localStorage.getItem('user_profile_portfolio') || 'https://sarahjenkins.dev');
    setLinkedInUrl(localStorage.getItem('user_profile_linkedin') || 'https://linkedin.com/in/sarahjenkins');
    
    fetchApplications();
  }, []);

  const handleSaveProfile = (
    resumeText: string,
    name: string,
    title: string,
    exp: number,
    loc: string,
    skillsList: string[],
    salary: string,
    portfolio: string,
    linkedin: string
  ) => {
    localStorage.setItem('user_resume_text', resumeText);
    setStoredResume(resumeText);
    
    localStorage.setItem('user_profile_name', name);
    setFullName(name);
    
    localStorage.setItem('user_profile_title', title);
    setTargetTitle(title);
    
    localStorage.setItem('user_profile_exp', exp.toString());
    setExperienceYears(exp);
    
    localStorage.setItem('user_profile_location', loc);
    setLocation(loc);
    
    localStorage.setItem('user_profile_skills', JSON.stringify(skillsList));
    setSkills(skillsList);
    
    localStorage.setItem('user_profile_salary', salary);
    setTargetSalary(salary);
    
    localStorage.setItem('user_profile_portfolio', portfolio);
    setPortfolioUrl(portfolio);
    
    localStorage.setItem('user_profile_linkedin', linkedin);
    setLinkedInUrl(linkedin);
    
    alert('Candidate profile & resume saved successfully!');
  };

  const handleAddSkill = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (newSkill.trim() && !skills.includes(newSkill.trim())) {
      setSkills([...skills, newSkill.trim()]);
      setNewSkill('');
    }
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    setSkills(skills.filter(s => s !== skillToRemove));
  };

  const getScoreColor = (score?: number) => {
    if (score === undefined || score === null) return 'text-slate-400 bg-slate-800/80';
    if (score < 50) return 'text-rose-400 bg-rose-950/60 border-rose-900/40';
    if (score <= 75) return 'text-amber-400 bg-amber-950/60 border-amber-900/40';
    return 'text-emerald-400 bg-emerald-950/60 border-emerald-900/40';
  };

  const getScoreBorder = (score?: number) => {
    if (score === undefined || score === null) return 'border-slate-800';
    if (score < 50) return 'border-rose-900/50 hover:border-rose-800';
    if (score <= 75) return 'border-amber-900/50 hover:border-amber-800';
    return 'border-emerald-900/50 hover:border-emerald-800';
  };

  // Orchestrate: Create -> Parser Agent -> Fit Scorer Agent -> Update Markdown
  const handleAddApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company || !roleTitle || !jdText) {
      alert('Please fill out all required fields.');
      return;
    }

    try {
      setAiError(null);
      
      // Step 1: Create application record
      setAiStep('creating');
      const createRes = await fetch(`${API_URL}/pods/${POD_ID}/datastore/tables/applications/records`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          data: {
            company,
            role_title: roleTitle,
            jd_text: jdText,
            jd_url: jdUrl,
            source,
            status: 'saved',
            applied_date: new Date().toISOString().split('T')[0]
          }
        })
      });
      if (!createRes.ok) {
        throw new Error(`Failed to create application record: ${createRes.statusText}`);
      }
      const newRec = await createRes.json();

      if (!newRec || !newRec.id) {
        throw new Error('Failed to create initial application record');
      }

      const recordId = newRec.id as string;

      // Step 2: Run jd_parser agent
      setAiStep('parsing');
      await runAgentAndWait('jd_parser', {
        application_id: recordId,
        text: jdText
      });

      // Wait 5 seconds to ensure DB write is complete
      await new Promise((resolve) => setTimeout(resolve, 5000));

      // Fetch the updated record to retrieve extracted parsed_requirements
      setAiStep('scoring');
      const getRes = await fetch(`${API_URL}/pods/${POD_ID}/datastore/tables/applications/records/${recordId}`, {
        method: 'GET',
        headers: authHeaders
      });
      if (!getRes.ok) {
        throw new Error(`Failed to get application record: ${getRes.statusText}`);
      }
      const parsedRec = (await getRes.json()) as ApplicationRecord;
      const parsedReqs = parsedRec.parsed_requirements || {};

      // Step 3: Run fit_scorer agent
      const fitResult = await runAgentAndWait('fit_scorer', {
        application_id: recordId,
        parsed_requirements: parsedReqs,
        resume_text: storedResume || 'No resume stored.'
      });

      // Save strengths and gaps back to the notes column
      setAiStep('saving');
      const strengths = fitResult?.strengths || [];
      const gaps = fitResult?.gaps || [];
      
      let strengthsGapsMarkdown = '';
      if (strengths.length > 0 || gaps.length > 0) {
        strengthsGapsMarkdown = `### Matching Strengths\n${strengths.map((s: string) => `- ${s}`).join('\n')}\n\n### Gaps\n${gaps.map((g: string) => `- ${g}`).join('\n')}`;
      }

      const fitScore = typeof fitResult?.fit_score === 'number' ? fitResult.fit_score : (fitResult?.fit_score ? parseInt(fitResult.fit_score, 10) : null);
      const updateRes = await fetch(`${API_URL}/pods/${POD_ID}/datastore/tables/applications/records/${recordId}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          data: {
            notes: strengthsGapsMarkdown,
            fit_score: fitScore
          }
        })
      });
      if (!updateRes.ok) {
        throw new Error(`Failed to update application record: ${updateRes.statusText}`);
      }

      setAiStep('complete');
      await fetchApplications();

      setTimeout(() => {
        setIsAddModalOpen(false);
        setAiStep('idle');
        // Reset form inputs
        setCompany('');
        setRoleTitle('');
        setJdText('');
        setJdUrl('');
        setSource('');
      }, 1500);

    } catch (err: any) {
      console.error(err);
      setAiStep('failed');
      setAiError(err.message || 'An error occurred during application processing');
    }
  };

  // Update application status
  const handleTransition = async (app: ApplicationRecord, nextStatus: ApplicationRecord['status']) => {
    try {
      const transitionRes = await fetch(`${API_URL}/pods/${POD_ID}/datastore/tables/applications/records/${app.id}`, {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          data: {
            status: nextStatus
          }
        })
      });
      if (!transitionRes.ok) {
        throw new Error(`Failed to update status: ${transitionRes.statusText}`);
      }
      
      // Refresh local list
      await fetchApplications();
      
      // Update selected app state if open
      if (selectedApp && selectedApp.id === app.id) {
        setSelectedApp({ ...selectedApp, status: nextStatus });
      }
    } catch (err: any) {
      alert(`Failed to update status: ${err.message}`);
    }
  };

  // Run resume advisor
  const handleGetAdvisorSuggestions = async (app: ApplicationRecord) => {
    if (!storedResume) {
      alert('Please save your resume in the Settings tab before running the Resume Advisor.');
      return;
    }
    try {
      setIsAdvisorLoading(true);
      setAdvisorSuggestions(null);
      
      const advisorResult = await runAgentAndWait('resume_advisor', {
        parsed_requirements: app.parsed_requirements || {},
        resume_text: storedResume
      });

      let suggestionsData: any = null;

      if (advisorResult) {
        let extracted = advisorResult;
        
        // If it's a wrapper object with 'output' (like {status, output, error})
        if (extracted && typeof extracted === 'object' && 'output' in extracted) {
          extracted = (extracted as any).output;
        }

        // If extracted is a string, check if it contains a JSON block or is JSON
        if (typeof extracted === 'string') {
          const jsonMatch = extracted.match(/```json\s*([\s\S]*?)\s*```/);
          if (jsonMatch) {
            try {
              const parsed = JSON.parse(jsonMatch[1]);
              suggestionsData = parsed.suggestions || parsed;
            } catch (e) {
              console.warn("Failed to parse json block in advisorResult:", e);
              suggestionsData = extracted;
            }
          } else {
            try {
              const parsed = JSON.parse(extracted);
              suggestionsData = parsed.suggestions || parsed;
            } catch (e) {
              suggestionsData = extracted; // Keep as raw Markdown/text string
            }
          }
        } else if (typeof extracted === 'object' && extracted !== null) {
          suggestionsData = (extracted as any).suggestions || extracted;
        }
      }

      if (suggestionsData) {
        setAdvisorSuggestions(suggestionsData);
      } else {
        setAdvisorSuggestions([]);
      }
    } catch (err: any) {
      alert(`Advisor failed: ${err.message}`);
    } finally {
      setIsAdvisorLoading(false);
    }
  };

  // Calculate dashboard statistics
  const totalApps = applications.length;
  
  const fitScoredApps = applications.filter(
    (a) => a.fit_score !== undefined && a.fit_score !== null
  );
  const avgFitScore = fitScoredApps.length > 0
    ? Math.round(fitScoredApps.reduce((acc, curr) => acc + (curr.fit_score || 0), 0) / fitScoredApps.length)
    : 0;

  const activeInterviews = applications.filter((a) => a.status === 'interview').length;
  const activeOffers = applications.filter((a) => a.status === 'offer').length;

  return (
    <div className="min-h-screen bg-[#07090e] text-slate-100 flex flex-col font-sans selection:bg-blue-650 selection:text-white relative overflow-hidden">
      {/* Glow Backdrop Blobs */}
      <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-blue-600/10 blur-[130px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-teal-500/10 blur-[130px] pointer-events-none" />
      <div className="absolute top-[30%] right-[20%] w-[35%] h-[35%] rounded-full bg-indigo-500/5 blur-[120px] pointer-events-none" />
      
      {/* Header */}
      <header className="border-b border-[#1E293B]/50 bg-[#0E131F]/90 backdrop-blur sticky top-0 z-40 px-4 py-4 md:px-8">
        <div className="max-w-[92rem] mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-blue-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <svg className="h-6 w-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-white to-blue-200 bg-clip-text text-transparent">Command Centre</h1>
              <p className="text-xs text-slate-400 hidden sm:block">AI-Powered Job Application Board</p>
            </div>
          </div>
          
          <div className="flex items-center space-x-4">
            <nav className="flex space-x-1 bg-slate-950 p-1 rounded-xl border border-slate-850">
              <button
                onClick={() => setActiveTab('board')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${activeTab === 'board' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
              >
                Applications
              </button>
              <button
                onClick={() => setActiveTab('settings')}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${activeTab === 'settings' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-400 hover:text-slate-200'}`}
              >
                Profile & Resume
              </button>
            </nav>

            <button
              onClick={fetchApplications}
              disabled={isAppsLoading}
              title="Refresh board data"
              className="bg-slate-900 border border-slate-800 hover:bg-slate-850 text-slate-300 p-2 rounded-xl transition-all"
            >
              <svg className={`h-4 w-4 ${isAppsLoading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 8H18.2" />
              </svg>
            </button>

            <button
              onClick={() => setIsAddModalOpen(true)}
              className="bg-gradient-to-r from-blue-600 to-indigo-650 hover:from-blue-500 hover:to-indigo-550 text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-lg shadow-blue-500/20 flex items-center space-x-1.5 transition-all hover:-translate-y-0.5 active:translate-y-0"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              <span>Add Job</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-grow max-w-[92rem] w-full mx-auto px-4 py-6 md:px-8">
        {appsError && (
          <div className="bg-rose-950/40 border border-rose-900/60 rounded-xl p-4 mb-6 text-rose-200 flex items-center space-x-3 text-sm">
            <svg className="h-5 w-5 text-rose-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span>Error connecting to datastore: {appsError.message}</span>
          </div>
        )}

        {activeTab === 'board' ? (
          <div className="h-full flex flex-col">
            {/* Analytics Summary Row */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-[#101422]/50 backdrop-blur-sm border border-[#1e293b]/50 p-4 rounded-2xl flex flex-col justify-center shadow-md relative overflow-hidden group hover:border-indigo-500/50 transition-all duration-300">
                <div className="absolute top-0 left-0 h-1 w-full bg-gradient-to-r from-indigo-500 to-purple-500 opacity-60" />
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-display">Total Applications</span>
                <span className="text-2xl font-bold text-white mt-1 font-display tracking-tight">{totalApps}</span>
              </div>
              <div className="bg-[#101422]/50 backdrop-blur-sm border border-[#1e293b]/50 p-4 rounded-2xl flex flex-col justify-center shadow-md relative overflow-hidden group hover:border-emerald-500/50 transition-all duration-300">
                <div className="absolute top-0 left-0 h-1 w-full bg-gradient-to-r from-emerald-500 to-teal-500 opacity-60" />
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-display">Avg Match Fit</span>
                <span className="text-2xl font-bold text-emerald-400 mt-1 font-display tracking-tight">{avgFitScore > 0 ? `${avgFitScore}%` : '—'}</span>
              </div>
              <div className="bg-[#101422]/50 backdrop-blur-sm border border-[#1e293b]/50 p-4 rounded-2xl flex flex-col justify-center shadow-md relative overflow-hidden group hover:border-blue-500/50 transition-all duration-300">
                <div className="absolute top-0 left-0 h-1 w-full bg-gradient-to-r from-blue-500 to-cyan-500 opacity-60" />
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-display">Active Interviews</span>
                <span className="text-2xl font-bold text-blue-400 mt-1 font-display tracking-tight">{activeInterviews}</span>
              </div>
              <div className="bg-[#101422]/50 backdrop-blur-sm border border-[#1e293b]/50 p-4 rounded-2xl flex flex-col justify-center shadow-md relative overflow-hidden group hover:border-purple-500/50 transition-all duration-300">
                <div className="absolute top-0 left-0 h-1 w-full bg-gradient-to-r from-purple-500 to-pink-500 opacity-60" />
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest font-display font-medium">Offers Received</span>
                <span className="text-2xl font-bold text-purple-400 mt-1 font-display tracking-tight">{activeOffers}</span>
              </div>
            </div>

            {/* Mobile Filter Tabs (below 640px) */}
            <div className="sm:hidden mb-6">
              <label htmlFor="status-filter" className="block text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider">Filter by Status</label>
              <select
                id="status-filter"
                value={mobileStatusFilter}
                onChange={(e) => setMobileStatusFilter(e.target.value as ApplicationRecord['status'])}
                className="w-full bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 text-sm font-medium focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              >
                {STATUS_COLUMNS.map((col) => (
                  <option key={col.key} value={col.key}>
                    {col.label} ({applications.filter(a => a.status === col.key).length})
                  </option>
                ))}
              </select>
            </div>

            {/* Desktop Kanban Board (visible above 640px) */}
            <div className="hidden sm:flex sm:flex-row gap-4 items-start overflow-x-auto pb-6 scrollbar-thin select-none">
              {STATUS_COLUMNS.map((col) => {
                const colApps = applications.filter((app) => app.status === col.key);
                const topBorderColor = 
                  col.key === 'saved' ? 'border-t-slate-500' :
                  col.key === 'applied' ? 'border-t-blue-500' :
                  col.key === 'screening' ? 'border-t-amber-500' :
                  col.key === 'interview' ? 'border-t-violet-500' :
                  col.key === 'offer' ? 'border-t-emerald-500' :
                  'border-t-rose-500';

                return (
                  <div key={col.key} className={`flex flex-col bg-[#0b0f19]/30 backdrop-blur-sm border border-[#1e293b]/60 border-t-2 ${topBorderColor} rounded-2xl p-3 w-[290px] min-w-[290px] lg:w-[310px] lg:min-w-[310px] min-h-[580px] shrink-0`}>
                    <div className="flex items-center justify-between mb-4 px-2 pt-1">
                      <div className="flex items-center space-x-2">
                        <span className={`h-2 w-2 rounded-full ${col.dotColor}`} />
                        <h2 className="text-xs font-extrabold text-slate-300 uppercase tracking-wider font-display">{col.label}</h2>
                      </div>
                      <span className="bg-slate-800/80 text-slate-400 px-2 py-0.5 rounded-md text-[10px] font-bold">{colApps.length}</span>
                    </div>

                    <div className="space-y-3 flex-grow overflow-y-auto max-h-[66vh] pr-1">
                      {colApps.map((app) => {
                        const fitScoreColor = app.fit_score !== undefined && app.fit_score !== null
                          ? app.fit_score >= 75 ? 'border-l-emerald-500 shadow-emerald-500/5' : app.fit_score >= 50 ? 'border-l-amber-500 shadow-amber-500/5' : 'border-l-rose-500 shadow-rose-500/5'
                          : 'border-l-slate-700';

                        return (
                          <div
                            key={app.id}
                            onClick={() => {
                              setSelectedApp(app);
                              setAdvisorSuggestions(null);
                            }}
                            className={`bg-[#0e1320]/50 backdrop-blur-sm border border-[#1e293b]/50 border-l-4 ${fitScoreColor} hover:border-slate-700 hover:bg-[#131b2e]/60 p-4 rounded-xl shadow-md transition-all duration-300 cursor-pointer hover:-translate-y-1 hover:shadow-xl hover:shadow-blue-500/5 active:scale-[0.98] group`}
                          >
                            <div className="flex justify-between items-center mb-2 gap-2">
                              <span className="text-[10px] font-bold text-slate-400 tracking-wide uppercase truncate max-w-[70%]">{app.company}</span>
                              {app.fit_score !== undefined && app.fit_score !== null && (
                                <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md border shadow-sm ${getScoreColor(app.fit_score)}`}>
                                  {app.fit_score}%
                                </span>
                              )}
                            </div>
                            <h3 className="text-xs font-bold text-white mb-3 group-hover:text-blue-400 transition-colors line-clamp-2 leading-relaxed tracking-normal font-display">{app.role_title}</h3>
                            {app.applied_date && (
                              <div className="flex items-center text-[10px] text-slate-500 font-medium">
                                <svg className="h-3.5 w-3.5 mr-1.5 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                </svg>
                                <span>{app.applied_date}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {colApps.length === 0 && (
                        <div className="border border-dashed border-slate-850 rounded-xl p-8 text-center text-slate-600 text-xs">
                          No jobs
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Mobile Stack view */}
            <div className="sm:hidden space-y-3">
              {applications.filter((app) => app.status === mobileStatusFilter).map((app) => (
                <div
                  key={app.id}
                  onClick={() => {
                    setSelectedApp(app);
                    setAdvisorSuggestions(null);
                  }}
                  className={`bg-slate-900 border ${getScoreBorder(app.fit_score)} p-4 rounded-xl flex items-center justify-between active:scale-[0.98] transition-all`}
                >
                  <div className="flex-grow">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider block mb-0.5">{app.company}</span>
                    <h3 className="text-base font-bold text-white">{app.role_title}</h3>
                    {app.applied_date && <span className="text-xs text-slate-500 mt-1 block">{app.applied_date}</span>}
                  </div>
                  {app.fit_score !== undefined && app.fit_score !== null && (
                    <span className={`text-sm font-bold px-2 py-1 rounded-md border ${getScoreColor(app.fit_score)}`}>
                      {app.fit_score}% Match
                    </span>
                  )}
                </div>
              ))}

              {applications.filter((app) => app.status === mobileStatusFilter).length === 0 && (
                <div className="border border-dashed border-slate-800 rounded-2xl p-12 text-center text-slate-500 text-sm">
                  No applications in this category.
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Profile & Settings */
          <div className="max-w-6xl mx-auto space-y-8">
            {/* Header info */}
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight font-display">My Professional Profile</h2>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">Customize your candidate card metadata and sync your plain text resume. This information fuels the match fit evaluator and resume recommendations.</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Virtual Pass + Forms (7 cols) */}
              <div className="lg:col-span-7 space-y-6">
                
                {/* 1. Dynamic Profile pass preview */}
                <div className="relative bg-gradient-to-br from-[#0f1422] to-[#070b13] border border-[#1e293b]/70 p-6 rounded-3xl overflow-hidden shadow-2xl group transition-all duration-300 hover:border-blue-500/30">
                  <div className="absolute -top-24 -left-24 h-48 w-48 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />
                  <div className="absolute -bottom-24 -right-24 h-48 w-48 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />

                  {/* Pulsing card indicator badge */}
                  <span className="absolute top-4 right-4 flex items-center space-x-1.5 text-[9px] font-extrabold text-blue-400 bg-blue-950/40 border border-blue-900/35 px-2 py-0.5 rounded-full uppercase tracking-wider">
                    <span className="h-1.5 w-1.5 rounded-full bg-blue-400 animate-pulse"/>
                    <span>Interactive Pass</span>
                  </span>

                  {/* Candidate Identity Header */}
                  <div className="flex items-center space-x-4 relative z-10">
                    <div className="h-14 w-14 rounded-full bg-gradient-to-tr from-blue-600 to-cyan-400 text-white font-extrabold text-lg flex items-center justify-center shadow-lg shadow-blue-500/10 border-2 border-slate-900">
                      {fullName ? fullName.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) : 'ME'}
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white tracking-tight">{fullName || 'Candidate Name'}</h3>
                      <p className="text-xs text-blue-400 font-medium tracking-wide mt-0.5">{targetTitle || 'Target Job Title'}</p>
                      
                      {location && (
                        <div className="flex items-center text-[10px] text-slate-500 mt-1">
                          <svg className="h-3 w-3 mr-1 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                          <span>{location}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Core details row */}
                  <div className="grid grid-cols-2 gap-4 mt-6 pt-4 border-t border-slate-800/60 relative z-10">
                    <div>
                      <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-widest">Experience Level</span>
                      <span className="text-xs font-bold text-slate-300 mt-0.5 block">{experienceYears} {experienceYears === 1 ? 'Year' : 'Years'} Professional</span>
                    </div>
                    <div>
                      <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-widest">Target Salary</span>
                      <span className="text-xs font-bold text-emerald-400 mt-0.5 block">{targetSalary || 'Not specified'}</span>
                    </div>
                  </div>

                  {/* Candidate Skills tags block */}
                  <div className="mt-5 pt-4 border-t border-slate-800/60 relative z-10">
                    <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-2.5">Key Core Competencies</span>
                    <div className="flex flex-wrap gap-1.5">
                      {skills.map((s) => (
                        <span key={s} className="bg-slate-900/80 border border-slate-800 text-slate-300 text-[9px] font-semibold px-2 py-0.5 rounded-md hover:border-blue-500/20 hover:text-white transition-all cursor-default">
                          {s}
                        </span>
                      ))}
                      {skills.length === 0 && (
                        <span className="text-[10px] text-slate-500 italic">No skills listed yet. Add skills below.</span>
                      )}
                    </div>
                  </div>

                  {/* Links Row */}
                  {(portfolioUrl || linkedInUrl) && (
                    <div className="mt-5 pt-4 border-t border-slate-800/60 flex items-center space-x-3 text-[10px] relative z-10 text-slate-400">
                      {portfolioUrl && (
                        <a href={portfolioUrl} target="_blank" rel="noopener noreferrer" className="hover:text-blue-400 flex items-center space-x-1 font-medium bg-slate-900 px-2 py-1 rounded border border-slate-850">
                          <svg className="h-3 w-3 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
                          </svg>
                          <span>Portfolio</span>
                        </a>
                      )}
                      {linkedInUrl && (
                        <a href={linkedInUrl} target="_blank" rel="noopener noreferrer" className="hover:text-blue-400 flex items-center space-x-1 font-medium bg-slate-900 px-2 py-1 rounded border border-slate-850">
                          <svg className="h-3 w-3 text-slate-500" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.779-1.75-1.75s.784-1.75 1.75-1.75 1.75.779 1.75 1.75-.784 1.75-1.75 1.75zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
                          </svg>
                          <span>LinkedIn</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Profile Strength Meter */}
                <div className="bg-[#0f1422]/30 backdrop-blur-sm border border-[#1e293b]/50 p-5 rounded-2xl">
                  {/* Completeness logic calculator */}
                  {(() => {
                    let score = 0;
                    if (fullName.trim()) score += 15;
                    if (targetTitle.trim()) score += 15;
                    if (location.trim()) score += 10;
                    if (storedResume.trim().length > 100) score += 30;
                    if (skills.length >= 3) score += 20;
                    if (portfolioUrl.trim() || linkedInUrl.trim()) score += 10;
                    
                    let strengthText = 'Needs Work';
                    let progressColor = 'from-red-500 to-amber-500';
                    if (score > 40 && score < 75) {
                      strengthText = 'Good Profile';
                      progressColor = 'from-amber-500 to-blue-500';
                    } else if (score >= 75) {
                      strengthText = 'All-Star Candidate';
                      progressColor = 'from-blue-500 to-emerald-400';
                    }

                    return (
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-slate-400 uppercase tracking-wider font-display">Profile Strength</span>
                          <span className="text-xs font-extrabold text-white">{score}% — {strengthText}</span>
                        </div>
                        <div className="h-2 w-full bg-slate-950 rounded-full overflow-hidden p-[1px]">
                          <div className={`h-full bg-gradient-to-r ${progressColor} rounded-full transition-all duration-500`} style={{ width: `${score}%` }} />
                        </div>
                        <p className="text-[10px] text-slate-500 mt-2 font-medium">
                          {score < 40 && "⚠️ Fill out your name, title, location, skills and paste your full resume to enable full AI matching accuracy."}
                          {score >= 40 && score < 75 && "👍 Good start! Add a solid resume plain text (at least 100 characters) and at least 3 skills to make it robust."}
                          {score >= 75 && "✨ All-Star Profile! Your dashboard has maximum context for evaluating matches and generating custom resume suggestions."}
                        </p>
                      </div>
                    );
                  })()}
                </div>

                {/* 3. Interactive details inputs card */}
                <div className="bg-[#0f1422]/30 border border-[#1e293b]/55 p-6 rounded-2xl space-y-4 shadow-md">
                  <h3 className="text-xs font-extrabold text-slate-300 uppercase tracking-widest mb-4 font-display">Update Profile Info</h3>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Full Name</label>
                      <input 
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Sarah Jenkins"
                        className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Target Title</label>
                      <input 
                        type="text"
                        value={targetTitle}
                        onChange={(e) => setTargetTitle(e.target.value)}
                        placeholder="Senior Frontend Architect"
                        className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Primary Location</label>
                      <input 
                        type="text"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="Remote / New York, NY"
                        className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Expected Salary</label>
                      <input 
                        type="text"
                        value={targetSalary}
                        onChange={(e) => setTargetSalary(e.target.value)}
                        placeholder="$140,000/yr"
                        className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Slider for experience */}
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">Years of Experience</label>
                      <span className="text-xs font-bold text-blue-400">{experienceYears} {experienceYears === 1 ? 'Year' : 'Years'}</span>
                    </div>
                    <input 
                      type="range"
                      min={0}
                      max={25}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(parseInt(e.target.value, 10))}
                      className="w-full h-1 bg-slate-950 rounded-lg appearance-none cursor-pointer accent-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">Portfolio Link</label>
                      <input 
                        type="url"
                        value={portfolioUrl}
                        onChange={(e) => setPortfolioUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">LinkedIn URL</label>
                      <input 
                        type="url"
                        value={linkedInUrl}
                        onChange={(e) => setLinkedInUrl(e.target.value)}
                        placeholder="https://linkedin.com/in/..."
                        className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Skills tags Cloud manager */}
                  <div className="border-t border-slate-850/60 pt-4">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Manage Competencies</label>
                    <div className="flex flex-wrap gap-1.5 mb-3 bg-slate-950/60 p-2.5 rounded-xl border border-slate-850">
                      {skills.map((s) => (
                        <span key={s} className="bg-slate-900 border border-slate-800 text-slate-350 text-[10px] font-semibold px-2 py-0.5 rounded flex items-center">
                          <span>{s}</span>
                          <button 
                            type="button"
                            onClick={() => handleRemoveSkill(s)}
                            className="ml-1 text-slate-500 hover:text-rose-400 transition-colors text-[9px] font-extrabold focus:outline-none"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      {skills.length === 0 && (
                        <span className="text-[10px] text-slate-500 italic">No skills added. Type a skill below.</span>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <input 
                        type="text"
                        value={newSkill}
                        onChange={(e) => setNewSkill(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddSkill();
                          }
                        }}
                        placeholder="Type skill (e.g. Docker, Figma) and press Enter"
                        className="flex-grow bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-xs text-white focus:border-blue-500 focus:outline-none"
                      />
                      <button 
                        type="button"
                        onClick={() => handleAddSkill()}
                        className="bg-slate-850 hover:bg-slate-800 border border-slate-800 text-slate-300 px-4 py-2 rounded-xl text-xs font-semibold"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Raw Resume pastes (5 cols) */}
              <div className="lg:col-span-5 space-y-6">
                <div className="bg-[#0f1422]/30 border border-[#1e293b]/55 p-6 rounded-2xl shadow-md flex flex-col h-full justify-between">
                  <div>
                    <div className="flex items-center space-x-2 mb-4">
                      <svg className="h-4.5 w-4.5 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      <h3 className="text-xs font-extrabold text-slate-355 uppercase tracking-widest font-display">Resume Context</h3>
                    </div>
                    
                    <label htmlFor="resume-input" className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Resume Plain Text</label>
                    <textarea
                      id="resume-input"
                      rows={16}
                      value={storedResume}
                      onChange={(e) => setStoredResume(e.target.value)}
                      placeholder="Paste your plain text resume here..."
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl px-4 py-3 text-xs focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono text-slate-350 placeholder-slate-650 leading-relaxed"
                    />
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-850/60">
                    <button
                      onClick={() => handleSaveProfile(
                        storedResume,
                        fullName,
                        targetTitle,
                        experienceYears,
                        location,
                        skills,
                        targetSalary,
                        portfolioUrl,
                        linkedInUrl
                      )}
                      className="w-full bg-gradient-to-r from-blue-600 to-indigo-650 hover:from-blue-500 hover:to-indigo-550 text-white py-3 rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-blue-500/20 transition-all hover:-translate-y-0.5 active:translate-y-0"
                    >
                      Save Profile & Sync Context
                    </button>
                  </div>
                </div>

                {/* Privacy Badge Card */}
                <div className="bg-[#0b0f19]/30 border border-[#1e293b]/40 p-4 rounded-xl flex items-start space-x-3">
                  <svg className="h-5 w-5 text-teal-500/80 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                  </svg>
                  <div>
                    <h4 className="text-[10px] font-bold text-slate-350 uppercase tracking-wider">Privacy Guaranteed</h4>
                    <p className="text-[9px] text-slate-500 mt-1 leading-relaxed font-medium">All profile fields and resume data are stored entirely inside your browser's LocalStorage database. No external tracking or profiles are created.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Add Application Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="border-b border-slate-800 px-6 py-4 flex items-center justify-between bg-slate-900/60">
              <h2 className="text-base font-bold text-white">Add New Job Application</h2>
              <button onClick={() => { if (aiStep === 'idle') setIsAddModalOpen(false) }} className="text-slate-400 hover:text-slate-200">
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {aiStep !== 'idle' ? (
              /* Processing UI overlay */
              <div className="flex-grow p-6 flex flex-col items-center justify-center text-center space-y-6 min-h-[300px]">
                {aiStep === 'complete' ? (
                  <div className="h-14 w-14 rounded-full bg-emerald-950 flex items-center justify-center text-emerald-400 animate-bounce">
                    <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                ) : aiStep === 'failed' ? (
                  <div className="h-14 w-14 rounded-full bg-rose-950 flex items-center justify-center text-rose-400">
                    <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                  </div>
                ) : (
                  <div className="relative flex items-center justify-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-4 border-slate-800 border-t-indigo-500"></div>
                  </div>
                )}
                
                <div>
                  <h3 className="font-bold text-white">
                    {aiStep === 'creating' && 'Creating Application Record...'}
                    {aiStep === 'parsing' && 'Extracting Requirements via Agent...'}
                    {aiStep === 'scoring' && 'Evaluating Match Score via Agent...'}
                    {aiStep === 'saving' && 'Saving Evaluation Results...'}
                    {aiStep === 'complete' && 'Application Scored successfully!'}
                    {aiStep === 'failed' && 'Agent Evaluation Failed'}
                  </h3>
                  <p className="text-xs text-slate-400 mt-2 max-w-[80%] mx-auto">
                    {aiStep === 'parsing' && 'The parser agent is reading the job description.'}
                    {aiStep === 'scoring' && 'The fit scorer agent is comparing the JD with your stored profile.'}
                    {aiStep === 'complete' && 'The new card has been added to the Kanban board.'}
                    {aiError && <span className="text-rose-400 block mt-2 font-mono text-[10px] break-words">{aiError}</span>}
                  </p>
                </div>

                {aiStep === 'failed' && (
                  <button
                    onClick={() => setAiStep('idle')}
                    className="bg-slate-850 hover:bg-slate-800 text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold"
                  >
                    Back to Form
                  </button>
                )}
              </div>
            ) : (
              /* Add Form */
              <form onSubmit={handleAddApplication} className="flex-grow p-6 space-y-4 overflow-y-auto">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="company-name" className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Company *</label>
                    <input
                      id="company-name"
                      type="text"
                      required
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="job-title" className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Role Title *</label>
                    <input
                      id="job-title"
                      type="text"
                      required
                      value={roleTitle}
                      onChange={(e) => setRoleTitle(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="job-url" className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">JD URL</label>
                  <input
                    id="job-url"
                    type="url"
                    value={jdUrl}
                    onChange={(e) => setJdUrl(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="job-source" className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Source (e.g. LinkedIn, Referral)</label>
                  <input
                    id="job-source"
                    type="text"
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="job-desc" className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Job Description *</label>
                  <textarea
                    id="job-desc"
                    required
                    rows={6}
                    value={jdText}
                    onChange={(e) => setJdText(e.target.value)}
                    placeholder="Paste the full job description text here..."
                    className="w-full bg-slate-950 border border-slate-850 rounded-xl px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="border-t border-slate-850 pt-4 flex justify-end space-x-3 bg-slate-900/60">
                  <button
                    type="button"
                    onClick={() => setIsAddModalOpen(false)}
                    className="px-4 py-2 border border-slate-800 rounded-xl text-sm font-medium hover:bg-slate-850"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="bg-gradient-to-r from-blue-600 to-indigo-650 hover:from-blue-500 hover:to-indigo-550 text-white px-5 py-2 rounded-xl text-sm font-semibold shadow-lg shadow-blue-500/20"
                  >
                    Save & Analyze
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Card Details Slide-over Drawer */}
      {selectedApp && (
        <div className="fixed inset-0 bg-black/40 z-50 flex justify-end backdrop-blur-sm transition-all duration-300">
          {/* Backdrop Click Dismiss */}
          <div className="absolute inset-0" onClick={() => setSelectedApp(null)} />
          
          <div className="bg-[#0e1424]/95 backdrop-blur-xl border-l border-[#1e293b]/70 w-full max-w-xl h-full shadow-2xl shadow-blue-950/25 flex flex-col relative z-10 animate-slide-in">
            {/* Modal Header */}
            <div className="border-b border-[#1e293b]/60 px-6 py-5 flex items-center justify-between bg-slate-900/40">
              <div>
                <span className="text-[10px] font-bold text-blue-450 uppercase tracking-widest">{selectedApp.company}</span>
                <h2 className="text-lg font-bold text-white tracking-tight mt-0.5 font-display">{selectedApp.role_title}</h2>
              </div>
              <button 
                onClick={() => setSelectedApp(null)} 
                className="text-slate-400 hover:text-slate-200 bg-slate-850/60 hover:bg-slate-800 p-2 rounded-xl border border-slate-800/80 transition-all duration-200"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Content */}
            <div className="flex-grow p-6 overflow-y-auto space-y-6 scrollbar-thin">
              {/* Score and Transitions Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
                <div className="bg-slate-950/40 backdrop-blur-sm border border-slate-850/60 p-4 rounded-xl flex items-center space-x-4">
                  <div className={`h-12 w-12 rounded-xl flex items-center justify-center font-extrabold text-sm border shadow-sm ${getScoreColor(selectedApp.fit_score)}`}>
                    {!storedResume ? '—' : (selectedApp.fit_score !== undefined && selectedApp.fit_score !== null ? `${selectedApp.fit_score}%` : 'N/A')}
                  </div>
                  <div className="flex-grow">
                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-display">Evaluation Score</h3>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed font-medium">
                      {!storedResume ? (
                        <span className="text-amber-400/90 font-medium">Add resume in Profile & Resume to see score</span>
                      ) : (
                        selectedApp.fit_score !== undefined && selectedApp.fit_score !== null
                          ? (selectedApp.fit_score < 50 ? 'Weak Match' : selectedApp.fit_score <= 75 ? 'Moderate Match' : 'Strong Match')
                          : 'Awaiting match evaluation.'
                      )}
                    </p>
                  </div>
                </div>

                <div className="bg-slate-950/40 backdrop-blur-sm border border-slate-850/60 p-4 rounded-xl space-y-4 flex flex-col justify-center">
                  <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider font-display">Pipeline Status</h3>
                  
                  {/* Pipeline Timeline Visualization */}
                  <div className="flex items-center justify-between relative px-2 py-1">
                    {/* Background Progress Bar */}
                    <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-slate-800 -translate-y-1/2 z-0" />
                    
                    {['saved', 'applied', 'screening', 'interview', 'offer'].map((stageKey, idx) => {
                      const isCurrent = selectedApp.status === stageKey;
                      const allStagesKeys = ['saved', 'applied', 'screening', 'interview', 'offer'];
                      const currentIndex = allStagesKeys.indexOf(selectedApp.status);
                      const isCompleted = currentIndex > allStagesKeys.indexOf(stageKey as any) && selectedApp.status !== 'rejected';
                      
                      return (
                        <div key={stageKey} className="flex flex-col items-center relative z-10">
                          <div className={`h-6 w-6 rounded-full flex items-center justify-center text-[10px] font-bold transition-all duration-300 border ${
                            isCurrent
                              ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-500/30 scale-110'
                              : isCompleted
                              ? 'bg-slate-800 border-slate-700 text-slate-400'
                              : 'bg-slate-900 border-slate-800 text-slate-600'
                          }`}>
                            {idx + 1}
                          </div>
                          <span className={`text-[9px] font-bold mt-1 uppercase tracking-wider ${
                            isCurrent ? 'text-blue-400 font-extrabold' : 'text-slate-500'
                          }`}>
                            {stageKey}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Actions to Advance Stage */}
                  <div className="border-t border-slate-850/60 pt-3">
                    <span className="block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-2">Change Stage</span>
                    <div className="flex flex-wrap gap-2">
                      {VALID_TRANSITIONS[selectedApp.status].map((nextStage) => (
                        <button
                          key={nextStage}
                          onClick={() => handleTransition(selectedApp, nextStage)}
                          className={`px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 shadow-md ${
                            nextStage === 'rejected'
                              ? 'bg-rose-950/40 hover:bg-rose-900/60 border border-rose-900/60 text-rose-300 shadow-rose-950/20'
                              : 'bg-blue-600 hover:bg-blue-500 border border-blue-500/20 text-white shadow-blue-950/20'
                          }`}
                        >
                          {nextStage}
                        </button>
                      ))}
                      {VALID_TRANSITIONS[selectedApp.status].length === 0 && (
                        <span className="text-[10px] text-slate-500 italic font-medium">No further stages available.</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Parsed Summary */}
              {selectedApp.parsed_requirements && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Role Summary</h3>
                  <div className="bg-slate-950 border border-slate-850 p-4 rounded-xl text-sm leading-relaxed text-slate-300">
                    <p>{selectedApp.parsed_requirements.summary || 'No summary extracted.'}</p>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4 pt-4 border-t border-slate-850">
                      <div>
                        <span className="block text-[10px] font-bold text-blue-400 uppercase tracking-wider mb-2 font-display">Must Haves</span>
                        <ul className="space-y-1.5">
                          {selectedApp.parsed_requirements.must_have_skills?.map((s) => (
                            <li key={s} className="flex items-start text-xs text-slate-300">
                              <span className="text-blue-500 mr-2 flex-shrink-0">•</span>
                              <span>{s}</span>
                            </li>
                          )) || <li className="text-xs text-slate-500 italic">None specified</li>}
                        </ul>
                      </div>
                      <div>
                        <span className="block text-[10px] font-bold text-purple-400 uppercase tracking-wider mb-2 font-display">Nice to Haves</span>
                        <ul className="space-y-1.5">
                          {selectedApp.parsed_requirements.nice_to_have_skills?.map((s) => (
                            <li key={s} className="flex items-start text-xs text-slate-300">
                              <span className="text-purple-500 mr-2 flex-shrink-0">•</span>
                              <span>{s}</span>
                            </li>
                          )) || <li className="text-xs text-slate-500 italic">None specified</li>}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Strengths & Gaps */}
              {selectedApp.notes && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Match Evaluation Breakdown</h3>
                  <div className="bg-slate-950 border border-slate-850 p-4 rounded-xl text-sm text-slate-300 space-y-4">
                    {selectedApp.notes.split('\n\n').map((block, idx) => {
                      if (block.startsWith('### Matching Strengths')) {
                        return (
                          <div key={idx}>
                            <h4 className="text-xs font-bold text-emerald-400 uppercase mb-2 flex items-center">
                              <svg className="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              Strengths
                            </h4>
                            <ul className="list-disc pl-4 space-y-1 text-slate-300 text-xs">
                              {block.split('\n').slice(1).map((li, i) => (
                                <li key={i}>{li.replace('- ', '')}</li>
                              ))}
                            </ul>
                          </div>
                        );
                      }
                      if (block.startsWith('### Gaps')) {
                        return (
                          <div key={idx}>
                            <h4 className="text-xs font-bold text-amber-400 uppercase mb-2 flex items-center">
                              <svg className="h-4 w-4 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                              </svg>
                              Gaps
                            </h4>
                            <ul className="list-disc pl-4 space-y-1 text-slate-300 text-xs">
                              {block.split('\n').slice(1).map((li, i) => (
                                <li key={i}>{li.replace('- ', '')}</li>
                              ))}
                            </ul>
                          </div>
                        );
                      }
                      return null;
                    })}
                  </div>
                </div>
              )}

              {/* Resume Advisor Suggestions Section */}
              <div className="border-t border-slate-850 pt-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">AI Resume Advisor</h3>
                  <button
                    onClick={() => handleGetAdvisorSuggestions(selectedApp)}
                    disabled={isAdvisorLoading}
                    className="bg-slate-850 hover:bg-slate-800 disabled:bg-slate-900 border border-slate-800 text-slate-300 px-4 py-2 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition-all"
                  >
                    {isAdvisorLoading ? (
                      <>
                        <div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-slate-500 border-t-blue-500"></div>
                        <span>Analyzing...</span>
                      </>
                    ) : (
                      <>
                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 01-2 2h0a2 2 0 01-2-2v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                        </svg>
                        <span>Analyze & Suggest Improvements</span>
                      </>
                    )}
                  </button>
                </div>

                {advisorSuggestions && (
                  <div className="space-y-3">
                    {Array.isArray(advisorSuggestions) ? (
                      advisorSuggestions.map((s: any, idx: number) => (
                        <div key={idx} className="bg-slate-950 border border-slate-850 p-4 rounded-xl space-y-3 text-xs leading-relaxed">
                          <div>
                            <span className="font-bold text-rose-400 block mb-1">Original Resume Section:</span>
                            <p className="text-slate-400 bg-slate-900/60 p-2.5 rounded font-mono text-[10px] border border-slate-850">{s.original_context}</p>
                          </div>
                          <div>
                            <span className="font-bold text-emerald-400 block mb-1">Suggested Rewritten Bullet:</span>
                            <p className="text-slate-200 bg-blue-950/25 p-2.5 rounded border border-blue-900/30">{s.rewritten_bullet}</p>
                          </div>
                          <div>
                            <span className="font-bold text-slate-400 block mb-1">Reasoning:</span>
                            <p className="text-slate-400">{s.reasoning}</p>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="bg-slate-950 border border-slate-850 p-4 rounded-xl text-xs leading-relaxed text-slate-300 whitespace-pre-wrap font-sans">
                        {typeof advisorSuggestions === 'string'
                          ? advisorSuggestions
                          : JSON.stringify(advisorSuggestions, null, 2)}
                      </div>
                    )}
                    {Array.isArray(advisorSuggestions) && advisorSuggestions.length === 0 && (
                      <p className="text-xs text-slate-500 italic text-center py-4">No suggestions generated.</p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="border-t border-slate-800/80 px-6 py-4 flex justify-end bg-slate-900/40">
              <button
                onClick={() => setSelectedApp(null)}
                className="bg-slate-850 hover:bg-slate-800 border border-slate-800/85 text-slate-350 px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all duration-200"
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
